import cron from 'node-cron';
import { db } from './db';
import { 
  jobs, 
  notificationRules, 
  notifications, 
  offices, 
  users,
  smsOptIns,
  jobAnalytics,
  platformAnalytics,
  archivedJobs,
  type NotificationRule 
} from '@shared/schema';
import { eq, and, sql, gte, lt } from 'drizzle-orm';
import { sendSMS } from './twilioClient';
import { storage } from './storage';

function substituteTemplate(template: string, variables: Record<string, any>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return variables[key] !== undefined ? String(variables[key]) : match;
  });
}

cron.schedule('0 0 * * *', async () => {
  console.log('Running overdue detection job...');
  
  try {
    const rules = await db.select().from(notificationRules).where(eq(notificationRules.enabled, true));
    
    for (const rule of rules) {
      const overdueJobs = await db.select()
        .from(jobs)
        .where(and(
          eq(jobs.officeId, rule.officeId),
          eq(jobs.status, rule.status),
          sql`EXTRACT(DAY FROM (NOW() - ${jobs.statusChangedAt})) > ${rule.maxDays}`
        ));
      
      for (const job of overdueJobs) {
        const daysOverdue = Math.floor(
          (Date.now() - job.statusChangedAt.getTime()) / (1000 * 60 * 60 * 24)
        );
        
        const office = await db.select().from(offices).where(eq(offices.id, job.officeId)).limit(1);
        const officePhone = office[0]?.phone || '';
        
        let recipients: string[] = [];
        
        if (rule.notifyUsers && Array.isArray(rule.notifyUsers) && rule.notifyUsers.length > 0) {
          recipients = recipients.concat(rule.notifyUsers as string[]);
        }
        
        if (rule.notifyRoles && Array.isArray(rule.notifyRoles) && rule.notifyRoles.length > 0) {
          const officeUsers = await db.select().from(users).where(eq(users.officeId, rule.officeId));
          const roleRecipients = officeUsers.filter(u => (rule.notifyRoles as string[]).includes(u.role));
          recipients = recipients.concat(roleRecipients.map(u => u.id));
        }
        
        recipients = Array.from(new Set(recipients));
        
        for (const userId of recipients) {
          await storage.createNotification({
            userId,
            type: "overdue_alert",
            title: `Job ${job.orderId} is overdue`,
            message: `Job has been in ${job.status} for ${daysOverdue} days (max ${rule.maxDays} days)`,
            jobId: job.id,
            linkTo: `/jobs/${job.id}`,
            actorId: null,
            metadata: {
              ruleId: rule.id,
              maxDays: rule.maxDays,
              daysOverdue,
              orderId: job.orderId
            }
          });
        }
        
        const jobPhone = job.phone;
        if (rule.smsEnabled && rule.smsTemplate && jobPhone) {
          const optIn = await db.select()
            .from(smsOptIns)
            .where(and(
              eq(smsOptIns.phone, jobPhone),
              eq(smsOptIns.officeId, job.officeId)
            ))
            .limit(1);

          if (optIn.length > 0) {
            const smsMessage = substituteTemplate(rule.smsTemplate, {
              job_type: job.jobType,
              status: job.status,
              days: daysOverdue,
              office_phone: officePhone
            });

            const result = await sendSMS(jobPhone, smsMessage);

            await storage.logSms({
              jobId: job.id,
              phone: jobPhone,
              message: smsMessage,
              status: result.success ? 'sent' : 'failed',
              messageSid: result.messageSid || null,
              errorCode: result.errorCode || null,
              errorMessage: result.error || null
            });
          }
        }
      }
    }
    
    console.log(`Overdue detection job completed. Processed ${rules.length} rules.`);
  } catch (error) {
    console.error('Overdue detection job failed:', error);
  }
});

cron.schedule('0 1 * * *', async () => {
  console.log('Running analytics aggregation job...');
  
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const allOffices = await db.select().from(offices);
    
    for (const office of allOffices) {
      const jobsCreatedToday = await db.select()
        .from(jobs)
        .where(and(
          eq(jobs.officeId, office.id),
          gte(jobs.createdAt, today),
          lt(jobs.createdAt, tomorrow)
        ));
      
      const jobsByStatus: Record<string, number> = {};
      const jobsByType: Record<string, number> = {};
      
      for (const job of jobsCreatedToday) {
        jobsByStatus[job.status] = (jobsByStatus[job.status] || 0) + 1;
        jobsByType[job.jobType] = (jobsByType[job.jobType] || 0) + 1;
      }
      
      const completedJobs = await db.select({
        avgTime: sql<number>`AVG(EXTRACT(EPOCH FROM (archived_at - original_created_at)) / 86400)::numeric`
      })
        .from(archivedJobs)
        .where(and(
          eq(archivedJobs.officeId, office.id),
          gte(archivedJobs.originalCreatedAt, today),
          lt(archivedJobs.originalCreatedAt, tomorrow)
        ));
      
      const avgCompletionTime = completedJobs[0]?.avgTime ? Math.round(completedJobs[0].avgTime) : null;
      
      await db.insert(jobAnalytics).values({
        officeId: office.id,
        date: today,
        totalJobsCreated: jobsCreatedToday.length,
        jobsByStatus,
        jobsByType,
        avgCompletionTime
      });
    }
    
    const allJobsCreatedToday = await db.select()
      .from(jobs)
      .where(and(
        gte(jobs.createdAt, today),
        lt(jobs.createdAt, tomorrow)
      ));
    
    const platformJobsByStatus: Record<string, number> = {};
    const platformJobsByType: Record<string, number> = {};
    
    for (const job of allJobsCreatedToday) {
      platformJobsByStatus[job.status] = (platformJobsByStatus[job.status] || 0) + 1;
      platformJobsByType[job.jobType] = (platformJobsByType[job.jobType] || 0) + 1;
    }
    
    const [officeStats] = await db.select({
      totalOffices: sql<number>`COUNT(*)`,
      activeOffices: sql<number>`COUNT(*) FILTER (WHERE enabled = true)`
    })
      .from(offices);
    
    const [userStats] = await db.select({
      totalUsers: sql<number>`COUNT(*)`
    })
      .from(users);
    
    const platformCompletedJobs = await db.select({
      avgTime: sql<number>`AVG(EXTRACT(EPOCH FROM (archived_at - original_created_at)) / 86400)::numeric`
    })
      .from(archivedJobs)
      .where(and(
        gte(archivedJobs.originalCreatedAt, today),
        lt(archivedJobs.originalCreatedAt, tomorrow)
      ));
    
    const platformAvgCompletionTime = platformCompletedJobs[0]?.avgTime 
      ? Math.round(platformCompletedJobs[0].avgTime) 
      : null;
    
    await db.insert(platformAnalytics).values({
      date: today,
      totalOffices: Number(officeStats.totalOffices) || 0,
      activeOffices: Number(officeStats.activeOffices) || 0,
      totalUsers: Number(userStats.totalUsers) || 0,
      totalJobsCreated: allJobsCreatedToday.length,
      jobsByStatus: platformJobsByStatus,
      jobsByType: platformJobsByType,
      avgCompletionTime: platformAvgCompletionTime
    });
    
    console.log(`Analytics aggregation job completed. Processed ${allOffices.length} offices.`);
  } catch (error) {
    console.error('Analytics aggregation job failed:', error);
  }
});

// Grace period enforcement + webhook event cleanup — runs daily at 00:30 UTC
cron.schedule('30 0 * * *', async () => {
  console.log('Running grace period enforcement, trial expiry, and webhook cleanup...');
  try {
    const { enforceExpiredGracePeriods, enforceExpiredTrials, pruneOldWebhookEvents, pruneExpiredIdempotencyCache } = await import('./portal/billing');
    const { sendAccountDisabledEmail } = await import('./portal/email');
    const { portalOffices, portalOfficeAdmins, portalUsers } = await import('@shared/schema');

    // Helper: send disable email to office owner
    const notifyDisabled = async (officeIds: string[], reason: "trial_expired" | "payment_failed") => {
      for (const officeId of officeIds) {
        try {
          const [row] = await db.select({
            email: portalUsers.email,
            firstName: portalUsers.firstName,
            officeName: portalOffices.name,
          })
            .from(portalOfficeAdmins)
            .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
            .innerJoin(portalOffices, eq(portalOffices.id, portalOfficeAdmins.officeId))
            .where(and(eq(portalOfficeAdmins.officeId, officeId), sql`${portalOfficeAdmins.role} = 'owner'`))
            .limit(1);
          if (row?.email) {
            await sendAccountDisabledEmail(row.email, row.officeName, reason, row.firstName);
          }
        } catch { /* fire-and-forget per office */ }
      }
    };

    const disabledIds = await enforceExpiredGracePeriods();
    if (disabledIds.length > 0) {
      console.log(`Grace period enforcement: disabled ${disabledIds.length} office(s) with expired grace periods.`);
      await notifyDisabled(disabledIds, "payment_failed");
    }

    const trialDisabledIds = await enforceExpiredTrials();
    if (trialDisabledIds.length > 0) {
      console.log(`Trial expiry enforcement: disabled ${trialDisabledIds.length} office(s) with expired trials.`);
      await notifyDisabled(trialDisabledIds, "trial_expired");
    }

    const prunedCount = await pruneOldWebhookEvents();
    if (prunedCount > 0) {
      console.log(`Webhook cleanup: pruned ${prunedCount} event(s) older than 30 days.`);
    }

    const idempotencyPruned = await pruneExpiredIdempotencyCache();
    if (idempotencyPruned > 0) {
      console.log(`Idempotency cache cleanup: pruned ${idempotencyPruned} expired entry/entries.`);
    }

    console.log('Grace period enforcement and cleanup completed.');
  } catch (error) {
    console.error('Grace period enforcement / webhook cleanup failed:', error);
  }
});

// Trial ending email reminder — runs daily at 3 PM UTC (~11 AM ET / 8 AM PT)
// Sends a reminder email to office owners whose trial ends in 2 calendar days.
cron.schedule('0 15 * * *', async () => {
  console.log('Running trial ending email reminder job...');
  try {
    const { portalOffices, portalOfficeAdmins, portalUsers } = await import('@shared/schema');
    const { sendTrialEndingEmail } = await import('./portal/email');

    // Find offices whose trial ends in ~2 days (between 1.5 and 2.5 days from now)
    const now = new Date();
    const windowStart = new Date(now.getTime() + 1.5 * 24 * 60 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + 2.5 * 24 * 60 * 60 * 1000);

    const expiringOffices = await db.select({
      id: portalOffices.id,
      name: portalOffices.name,
      trialEndsAt: portalOffices.trialEndsAt,
      subscriptionStatus: portalOffices.subscriptionStatus,
    })
      .from(portalOffices)
      .where(sql`${portalOffices.trialEndsAt} >= ${windowStart} AND ${portalOffices.trialEndsAt} < ${windowEnd} AND (${portalOffices.subscriptionStatus} IS NULL OR ${portalOffices.subscriptionStatus} = 'trialing')`);

    let sent = 0;
    for (const office of expiringOffices) {
      // Find the office owner's email
      const [admin] = await db.select({
        email: portalUsers.email,
        firstName: portalUsers.firstName,
      })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
        .where(and(
          eq(portalOfficeAdmins.officeId, office.id),
          sql`${portalOfficeAdmins.role} = 'owner'`,
        ))
        .limit(1);

      if (admin?.email) {
        const daysLeft = Math.ceil((office.trialEndsAt!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        await sendTrialEndingEmail(admin.email, office.name, daysLeft, office.trialEndsAt!, admin.firstName);
        sent++;
      }
    }

    if (sent > 0) {
      console.log(`Trial ending reminder: sent ${sent} email(s).`);
    }
  } catch (error) {
    console.error('Trial ending email reminder job failed:', error);
  }
});

// Trial-ends-today (T-0) email — runs daily at 3:15 PM UTC (between T-2 reminder and grace warning).
// Sends a single reminder to offices whose trial ends within the next ~24 hours and who haven't subscribed.
cron.schedule('15 15 * * *', async () => {
  console.log('Running T-0 trial-ends-today reminder job...');
  try {
    const { portalOffices, portalOfficeAdmins, portalUsers } = await import('@shared/schema');
    const { sendTrialEndsTodayEmail } = await import('./portal/email');

    // Find offices whose trial ends within the next 24 hours (and hasn't already ended).
    // Window is disjoint from the T-2 job (1.5-2.5 days) and from the grace-warning job (past expiry).
    const now = new Date();
    const windowEnd = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);

    const expiringToday = await db.select({
      id: portalOffices.id,
      name: portalOffices.name,
      trialEndsAt: portalOffices.trialEndsAt,
    })
      .from(portalOffices)
      .where(sql`${portalOffices.trialEndsAt} >= ${now} AND ${portalOffices.trialEndsAt} < ${windowEnd} AND ${portalOffices.stripeSubscriptionId} IS NULL AND (${portalOffices.subscriptionStatus} IS NULL OR ${portalOffices.subscriptionStatus} = 'trialing')`);

    let sent = 0;
    for (const office of expiringToday) {
      const [admin] = await db.select({
        email: portalUsers.email,
        firstName: portalUsers.firstName,
      })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
        .where(and(
          eq(portalOfficeAdmins.officeId, office.id),
          sql`${portalOfficeAdmins.role} = 'owner'`,
        ))
        .limit(1);

      if (admin?.email) {
        await sendTrialEndsTodayEmail(admin.email, office.name, office.trialEndsAt!, admin.firstName);
        sent++;
      }
    }

    if (sent > 0) {
      console.log(`T-0 trial-ends-today reminder: sent ${sent} email(s).`);
    }
  } catch (error) {
    console.error('T-0 trial-ends-today reminder job failed:', error);
  }
});

// Grace period warning emails — runs daily at 3:30 PM UTC (just after trial ending reminder)
// Sends warnings to offices in the grace period (trial expired but not yet disabled).
cron.schedule('30 15 * * *', async () => {
  console.log('Running grace period warning email job...');
  try {
    const { portalOffices, portalOfficeAdmins, portalUsers } = await import('@shared/schema');
    const { sendTrialGracePeriodEmail, sendPaymentFailedEmail } = await import('./portal/email');

    const now = new Date();
    let sent = 0;

    // Trial grace warnings: trial expired within last 2 days, no subscription, not yet disabled
    const trialGraceOffices = await db.select({
      id: portalOffices.id,
      name: portalOffices.name,
      trialEndsAt: portalOffices.trialEndsAt,
    })
      .from(portalOffices)
      .where(sql`
        ${portalOffices.trialEndsAt} IS NOT NULL
        AND ${portalOffices.trialEndsAt} < ${now}
        AND ${portalOffices.trialEndsAt} > ${new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)}
        AND ${portalOffices.stripeSubscriptionId} IS NULL
        AND ${portalOffices.status} != 'DISABLED'
      `);

    for (const office of trialGraceOffices) {
      const daysSinceExpiry = (now.getTime() - office.trialEndsAt!.getTime()) / (1000 * 60 * 60 * 24);
      const daysLeft = Math.max(1, Math.ceil(3 - daysSinceExpiry));
      // Grace ends 3 days after trial end (matches SOFT_GRACE_MS in licensing.ts)
      const graceEndsAt = new Date(office.trialEndsAt!.getTime() + 3 * 24 * 60 * 60 * 1000);

      const [admin] = await db.select({ email: portalUsers.email, firstName: portalUsers.firstName })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
        .where(and(eq(portalOfficeAdmins.officeId, office.id), sql`${portalOfficeAdmins.role} = 'owner'`))
        .limit(1);

      if (admin?.email) {
        await sendTrialGracePeriodEmail(admin.email, office.name, daysLeft, graceEndsAt, admin.firstName);
        sent++;
      }
    }

    // Payment grace warnings — two dunning stages during the 7-day past-due grace:
    //   day3: past_due for 2-4 days, stage != 'day3' and stage != 'day5' (mid-grace reminder)
    //   day5: past_due for 5-6 days, stage != 'day5' (final warning + SMS)
    // The immediate day1 email was already sent from the invoice.payment_failed webhook.
    const paymentGraceOffices = await db.select({
      id: portalOffices.id,
      name: portalOffices.name,
      phone: portalOffices.phone,
      pastDueAt: portalOffices.pastDueAt,
      lastPastDueNotifiedStage: portalOffices.lastPastDueNotifiedStage,
    })
      .from(portalOffices)
      .where(sql`
        ${portalOffices.subscriptionStatus} = 'past_due'
        AND ${portalOffices.pastDueAt} IS NOT NULL
        AND ${portalOffices.pastDueAt} > ${new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)}
        AND ${portalOffices.status} != 'DISABLED'
      `);

    for (const office of paymentGraceOffices) {
      const daysSincePastDue = (now.getTime() - office.pastDueAt!.getTime()) / (1000 * 60 * 60 * 24);
      const stage = office.lastPastDueNotifiedStage;

      let nextStage: 'day3' | 'day5' | null = null;
      if (daysSincePastDue >= 5 && stage !== 'day5') {
        nextStage = 'day5';
      } else if (daysSincePastDue >= 2 && daysSincePastDue < 5 && stage !== 'day3' && stage !== 'day5') {
        nextStage = 'day3';
      }
      if (!nextStage) continue;

      const [admin] = await db.select({ email: portalUsers.email, firstName: portalUsers.firstName })
        .from(portalOfficeAdmins)
        .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
        .where(and(eq(portalOfficeAdmins.officeId, office.id), sql`${portalOfficeAdmins.role} = 'owner'`))
        .limit(1);

      if (admin?.email) {
        await sendPaymentFailedEmail(admin.email, office.name, admin.firstName);
        sent++;
      }

      // Final warning also goes out as SMS to the office's business phone.
      if (nextStage === 'day5' && office.phone) {
        try {
          const { sendSMS } = await import('./twilioClient');
          const graceEndsAt = new Date(office.pastDueAt!.getTime() + 7 * 24 * 60 * 60 * 1000);
          const dateStr = graceEndsAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          await sendSMS(
            office.phone,
            `Otto: payment failed for ${office.name}. Update your card by ${dateStr} or access will pause. https://ottojobtracker.com/portal/billing`,
          );
        } catch (err: any) {
          console.error(`[dunning] SMS failed for ${office.id}:`, err?.message);
        }
      }

      await db.update(portalOffices)
        .set({ lastPastDueNotifiedStage: nextStage })
        .where(eq(portalOffices.id, office.id));
    }

    if (sent > 0) {
      console.log(`Grace period warnings: sent ${sent} email(s).`);
    }
  } catch (error) {
    console.error('Grace period warning email job failed:', error);
  }
});

// Payment-method-expiring warnings — runs daily at 3:45 PM UTC.
// Emails offices whose default card expires in the next 30 days (and again at 7 days).
// Dedup via portalOffices.cardExpiryNotifiedAt — cleared on invoice.payment_succeeded.
cron.schedule('45 15 * * *', async () => {
  console.log('Running payment-method-expiring warning job...');
  try {
    const { portalOffices, portalOfficeAdmins, portalUsers } = await import('@shared/schema');
    const { sendPaymentMethodExpiringEmail } = await import('./portal/email');
    const { getStripe } = await import('./portal/billing');

    const now = new Date();
    // Consider offices with an active or past_due subscription that have a Stripe customer.
    const offices = await db.select({
      id: portalOffices.id,
      name: portalOffices.name,
      stripeCustomerId: portalOffices.stripeCustomerId,
      cardExpiryNotifiedAt: portalOffices.cardExpiryNotifiedAt,
    })
      .from(portalOffices)
      .where(sql`${portalOffices.stripeCustomerId} IS NOT NULL
        AND ${portalOffices.subscriptionStatus} IN ('active', 'past_due', 'trialing')`);

    const stripe = getStripe();
    let sent = 0;
    for (const office of offices) {
      try {
        // Retrieve customer to find default payment method.
        const customer = await stripe.customers.retrieve(office.stripeCustomerId!);
        if (customer.deleted) continue;
        const defaultPmId =
          (customer as any).invoice_settings?.default_payment_method ||
          (customer as any).default_source;
        if (!defaultPmId || typeof defaultPmId !== 'string') continue;

        const pm = await stripe.paymentMethods.retrieve(defaultPmId);
        const card = pm.card;
        if (!card || typeof card.exp_month !== 'number' || typeof card.exp_year !== 'number') continue;

        // Compute card expiry date (end of exp_month).
        const cardExpiry = new Date(card.exp_year, card.exp_month, 0, 23, 59, 59);
        const daysUntilExpiry = (cardExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);

        // Notify at 30-day and 7-day marks. Skip if already notified within the last 21 days
        // (prevents daily re-sends between the two notification points).
        if (daysUntilExpiry > 30 || daysUntilExpiry < 0) continue;

        const alreadyNotifiedRecently = office.cardExpiryNotifiedAt
          && (now.getTime() - office.cardExpiryNotifiedAt.getTime()) < 21 * 24 * 60 * 60 * 1000;

        // Always send at the 7-day mark even if we sent at 30-day (second warning is important).
        const inSevenDayWindow = daysUntilExpiry <= 7;
        const inThirtyDayWindow = daysUntilExpiry <= 30 && daysUntilExpiry > 7;
        // For 30-day window: only send if not recently notified.
        // For 7-day window: send if last notified > 3 days ago (so the 30-day email doesn't suppress it).
        const shouldSendThirty = inThirtyDayWindow && !alreadyNotifiedRecently;
        const shouldSendSeven = inSevenDayWindow && (
          !office.cardExpiryNotifiedAt
          || (now.getTime() - office.cardExpiryNotifiedAt.getTime()) > 3 * 24 * 60 * 60 * 1000
        );
        if (!shouldSendThirty && !shouldSendSeven) continue;

        const [admin] = await db.select({ email: portalUsers.email, firstName: portalUsers.firstName })
          .from(portalOfficeAdmins)
          .innerJoin(portalUsers, eq(portalUsers.id, portalOfficeAdmins.userId))
          .where(and(eq(portalOfficeAdmins.officeId, office.id), sql`${portalOfficeAdmins.role} = 'owner'`))
          .limit(1);
        if (!admin?.email) continue;

        await sendPaymentMethodExpiringEmail(
          admin.email,
          office.name,
          card.brand || 'card',
          card.last4 || '????',
          card.exp_month,
          card.exp_year,
          admin.firstName,
        );
        await db.update(portalOffices)
          .set({ cardExpiryNotifiedAt: now })
          .where(eq(portalOffices.id, office.id));
        sent++;
      } catch (err: any) {
        console.error(`[card-expiring] office ${office.id}:`, err?.message);
      }
    }

    if (sent > 0) {
      console.log(`Card-expiring warning: sent ${sent} email(s).`);
    }
  } catch (error) {
    console.error('Card-expiring warning job failed:', error);
  }
});

export function startBackgroundJobs() {
  console.log('Background jobs scheduled - Overdue detection at midnight, Analytics at 1 AM, Grace period enforcement at 00:30, Trial reminders at 3 PM (T-2), 3:15 PM (T-0), 3:30 PM (grace), Card-expiring at 3:45 PM UTC');
}
