import { WebSocket } from 'ws';

const userConnections = new Map<string, Set<WebSocket>>();

export function broadcastToUser(userId: string, data: any): void {
  const connections = userConnections.get(userId);
  
  if (!connections || connections.size === 0) {
    return;
  }

  const message = JSON.stringify(data);
  let successCount = 0;
  let failCount = 0;

  connections.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(message);
        successCount++;
      } catch (error) {
        console.error(`Failed to send WebSocket message to user ${userId}:`, error);
        failCount++;
      }
    } else {
      failCount++;
    }
  });

  if (successCount > 0) {
    console.log(`Broadcast to user ${userId}: ${successCount} sent, ${failCount} failed`);
  }
}
