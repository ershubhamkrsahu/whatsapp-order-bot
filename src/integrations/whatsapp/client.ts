import { config } from '../../config';
import { logger } from '../../utils/logger';

export class WhatsappApiError extends Error {
  public code: number | string;
  public type: string;

  constructor(message: string, code: number | string, type: string) {
    super(message);
    this.name = 'WhatsappApiError';
    this.code = code;
    this.type = type;
  }
}

export class WhatsappClient {
  public async sendPayload(payload: any): Promise<any> {
    const token = config.WHATSAPP_TOKEN;
    const phoneId = config.WHATSAPP_PHONE_NUMBER_ID;

    if (!token || !phoneId) {
      throw new Error('WhatsApp integration disabled - credentials not configured');
    }

    const url = `https://graph.facebook.com/v25.0/${phoneId}/messages`;

    try {
      logger.info(`Meta API Request: POST ${url}`, { payload: JSON.stringify(payload) });
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        const errorData = data.error || {};
        const metaError = new WhatsappApiError(
          errorData.message || 'Unknown Meta API Error',
          errorData.code || 'UNKNOWN',
          errorData.type || 'UnknownType'
        );
        logger.error(`Meta API Error: ${metaError.message}`, { metaError });
        throw metaError;
      }

      logger.info('Meta API Response:', { data });
      return data;
    } catch (error) {
      if (error instanceof WhatsappApiError) {
        throw error;
      }
      logger.error('WhatsApp API request failed:', error);
      throw error;
    }
  }

  public async sendTextMessage(phoneNumber: string, text: string): Promise<any> {
    const payload = {
      messaging_product: 'whatsapp',
      to: phoneNumber,
      type: 'text',
      text: {
        body: text
      }
    };
    return this.sendPayload(payload);
  }
}
