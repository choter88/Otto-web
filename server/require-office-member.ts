import type { RequestHandler } from "express";

export function requireOfficeMember(paramName = "id"): RequestHandler {
  return (req, res, next) => {
    if (!req.isAuthenticated?.()) return res.status(401).json({ error: "Not authenticated" });
    const user = req.user as any;
    if (user.role === "super_admin" || user.officeId === req.params[paramName]) return next();
    return res.status(403).json({ error: "Forbidden" });
  };
}
