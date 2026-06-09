import { WhatsappClient, WhatsappApiError } from './client';
import { WhatsappFormatter } from './formatter';
import { BotResponse } from '../../types/bot.types';
import { logger } from '../../utils/logger';
import { replyFlowStatus, replyFlowLast } from '../../api/webhook/flowTrace';

export class WhatsappMessagingService {
  private client = new WhatsappClient();
  private formatter = new WhatsappFormatter();

  public async sendMessage(phoneNumber: string, text: string): Promise<any> {
    try {
      const result = await this.client.sendTextMessage(phoneNumber, text);
      logger.info(`WhatsApp message sent to ${phoneNumber}`);
      return { success: true, data: result };
    } catch (error) {
      logger.error(`WhatsApp message failed for ${phoneNumber}`, error);
      
      if (error instanceof WhatsappApiError) {
        return {
          success: false,
          metaError: {
            code: error.code,
            message: error.message,
            type: error.type
          }
        };
      }
      
      throw error;
    }
  }

  public async sendBotResponse(phoneNumber: string, response: BotResponse): Promise<any> {
    try {
      logger.info('FORMATTING_RESPONSE');
      const payload = this.formatter.formatPayload(phoneNumber, response);
      
      replyFlowStatus.formatterExecuted = true;
      replyFlowLast.whatsappPayload = payload;
      logger.info('WHATSAPP_PAYLOAD_READY', { payload });

      replyFlowStatus.whatsappSendAttempted = true;
      logger.info('SENDING_WHATSAPP_MESSAGE');
      
      const result = await this.client.sendPayload(payload);
      
      replyFlowStatus.whatsappSendSucceeded = true;
      replyFlowLast.metaResponse = result;
      logger.info('WHATSAPP_MESSAGE_SENT', { result });
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('WHATSAPP_REPLY_FLOW_ERROR', error);
      
      if (error instanceof WhatsappApiError) {
        replyFlowLast.metaResponse = {
          code: error.code,
          message: error.message,
          type: error.type
        };
        return {
          success: false,
          metaError: replyFlowLast.metaResponse
        };
      }
      
      throw error;
    }
  }
}
