export const replyFlowStatus = {
  webhookReceived: false,
  parsedMessage: false,
  handlerExecuted: false,
  botResponseGenerated: false,
  formatterExecuted: false,
  whatsappSendAttempted: false,
  whatsappSendSucceeded: false
};

export const replyFlowLast = {
  parsedMessage: null as any,
  botResponse: null as any,
  whatsappPayload: null as any,
  metaResponse: null as any
};

export const resetFlowTrace = () => {
  replyFlowStatus.webhookReceived = false;
  replyFlowStatus.parsedMessage = false;
  replyFlowStatus.handlerExecuted = false;
  replyFlowStatus.botResponseGenerated = false;
  replyFlowStatus.formatterExecuted = false;
  replyFlowStatus.whatsappSendAttempted = false;
  replyFlowStatus.whatsappSendSucceeded = false;
  
  replyFlowLast.parsedMessage = null;
  replyFlowLast.botResponse = null;
  replyFlowLast.whatsappPayload = null;
  replyFlowLast.metaResponse = null;
};
