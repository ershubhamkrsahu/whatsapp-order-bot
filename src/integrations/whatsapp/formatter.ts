import { BotResponse } from '../../types/bot.types';

export class WhatsappFormatter {
  public formatPayload(phoneNumber: string, response: BotResponse): any {
    const { text, buttons } = response;

    if (!buttons || buttons.length === 0) {
      return {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneNumber,
        type: 'text',
        text: { body: text }
      };
    }

    if (buttons.length <= 3) {
      return {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: phoneNumber,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text },
          action: {
            buttons: buttons.map(b => ({
              type: 'reply',
              reply: {
                id: b.id,
                title: b.title.substring(0, 20) // Meta limits title to 20 chars
              }
            }))
          }
        }
      };
    }

    // 4 or more options -> List Message
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phoneNumber,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text },
        action: {
          button: 'Select Option',
          sections: [
            {
              title: 'Options',
              rows: buttons.map(b => ({
                id: b.id,
                title: b.title.substring(0, 24) // Meta limits title to 24 chars
              }))
            }
          ]
        }
      }
    };
  }
}
