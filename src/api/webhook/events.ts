const events: any[] = [];
const MAX_EVENTS = 20;

export const addWebhookEvent = (event: any) => {
  events.unshift(event);
  if (events.length > MAX_EVENTS) {
    events.pop();
  }
};

export const getWebhookEvents = () => {
  return [...events];
};
