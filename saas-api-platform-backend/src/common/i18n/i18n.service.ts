import { Injectable } from '@nestjs/common';
import { RequestContext } from '../context/request-context';

const CATALOG: Record<'vi' | 'en', Record<string, string>> = {
  vi: {
    'ticket.created': 'Tạo yêu cầu hỗ trợ thành công',
    'ticket.transitioned': 'Cập nhật trạng thái ticket thành công',
    'ticket.not_found': 'Không tìm thấy ticket hỗ trợ',
    'ticket.invalid_transition': 'Chuyển đổi trạng thái ticket không hợp lệ',
    'firewall.blocked': 'Địa chỉ IP bị chặn bởi quy tắc tường lửa CIDR',
    'billing.calculated': 'Tính toán cước phí thành công',
  },
  en: {
    'ticket.created': 'Support ticket created successfully',
    'ticket.transitioned': 'Ticket status transitioned successfully',
    'ticket.not_found': 'Support ticket not found',
    'ticket.invalid_transition': 'Invalid ticket status transition',
    'firewall.blocked': 'Client IP blocked by CIDR firewall policy',
    'billing.calculated': 'Billing calculation completed successfully',
  },
};

@Injectable()
export class I18nService {
  t(key: string, locale?: 'vi' | 'en'): string {
    const lang = locale || RequestContext.getLocale();
    return CATALOG[lang]?.[key] || CATALOG.en[key] || key;
  }
}
