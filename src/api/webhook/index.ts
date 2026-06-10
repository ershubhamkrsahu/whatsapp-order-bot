import { Router, Request, Response } from 'express';
import { config } from '../../config';
import { logger } from '../../utils/logger';

const router = Router();

router.get('/', (req: Request, res: Response) => {
  logger.info('Webhook verification request received');
  
  const mode = req.query['hub.mode'];
  const challenge = req.query['hub.challenge'];
  const token = req.query['hub.verify_token'];

  const challengePresent = !!challenge;
  const tokenMatched = token === config.VERIFY_TOKEN;

  logger.info(`Webhook verification details: mode=${mode}, challenge present?=${challengePresent}, token matched?=${tokenMatched}`);

  if (mode === 'subscribe' && tokenMatched) {
    // Return hub.challenge directly as text/plain, per Meta documentation
    res.status(200).send(challenge);
  } else {
    res.status(403).end();
  }
});

import { MessageHandler } from '../../handlers/message.handler';
import { WhatsappMessagingService } from '../../integrations/whatsapp/service';
import { addWebhookEvent } from './events';
import { replyFlowStatus, replyFlowLast, resetFlowTrace } from './flowTrace';

const messageHandler = new MessageHandler();
const whatsappService = new WhatsappMessagingService();

router.post('/', async (req: Request, res: Response) => {
  const body = req.body;

  if (body.object === 'whatsapp_business_account') {
    resetFlowTrace();
    replyFlowStatus.webhookReceived = true;
    logger.info('WEBHOOK_RECEIVED');
    
    const entryCount = body.entry ? body.entry.length : 0;
    logger.info(`Incoming WhatsApp webhook: object=${body.object}, entry count=${entryCount}`);
    
    addWebhookEvent({
      timestamp: new Date().toISOString(),
      payload: body
    });

    try {
      if (
        body.entry &&
        body.entry[0].changes &&
        body.entry[0].changes[0] &&
        body.entry[0].changes[0].value.messages &&
        body.entry[0].changes[0].value.messages[0]
      ) {
        const message = body.entry[0].changes[0].value.messages[0];
        const phoneNumber = message.from;
        const messageId = message.id;
        
        let extractedText = '';

        if (message.type === 'text') {
          extractedText = message.text.body;
        } else if (message.type === 'interactive') {
          const interactive = message.interactive;
          if (interactive.type === 'button_reply') {
            extractedText = interactive.button_reply.id;
          } else if (interactive.type === 'list_reply') {
            extractedText = interactive.list_reply.id;
          }
        }

        if (extractedText) {
          replyFlowStatus.parsedMessage = true;
          replyFlowLast.parsedMessage = { messageId, phoneNumber, message: extractedText };
          logger.info(`PARSED_MESSAGE`, replyFlowLast.parsedMessage);
          
          logger.info('CALLING_MESSAGE_HANDLER');
          const botResponse = await messageHandler.handleIncomingMessage(messageId, phoneNumber, extractedText);
          replyFlowStatus.handlerExecuted = true;
          logger.info('MESSAGE_HANDLER_COMPLETED');
          
          if (botResponse === null) {
            // Duplicate message ignored by IdempotencyService
            return res.status(200).send('EVENT_RECEIVED');
          }

          replyFlowStatus.botResponseGenerated = true;
          replyFlowLast.botResponse = botResponse;
          logger.info('BOT_RESPONSE_GENERATED', { botResponse });

          // Send the rich response back to WhatsApp
          await whatsappService.sendBotResponse(phoneNumber, botResponse);
        }
      }

      res.status(200).send('EVENT_RECEIVED');
    } catch (error) {
      logger.error('WHATSAPP_REPLY_FLOW_ERROR', error);
      // Still return 200 to prevent Meta from retrying endlessly on non-recoverable logic errors
      res.status(200).send('EVENT_RECEIVED');
    }
  } else {
    res.status(404).end();
  }
});

router.get('/test', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    webhook: 'reachable'
  });
});

export const webhookRoutes = router;
