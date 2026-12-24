# SaaS API Platform Frontend (console)

Console của **SaaS API Platform**: nơi khách hàng quản lý API, khóa, gói dịch vụ, hóa đơn, webhook, và nơi quản trị viên vận hành nền tảng. Trang công khai (giới thiệu, bảng giá, tài liệu, trạng thái) là ứng dụng riêng ở [saas-api-platform-portal](../saas-api-platform-portal). Tổng quan của cả dự án nằm trong [README ở thư mục gốc](../README.md).

## Công nghệ

- Angular 21: standalone component, signals, `@if`/`@for`, reactive forms
- Tailwind CSS và SCSS, được biên dịch khi build
- Socket.IO cho log trực tiếp và thông báo
- Năm ngôn ngữ: Việt, Anh, Nhật, Hàn, Trung (`src/app/core/i18n`)
- Jest cho kiểm thử, ESLint và Prettier cho mã nguồn

## Chạy trên máy

Cần Node 24 và backend đang chạy ở `http://localhost:3000`, xem [README của backend](../saas-api-platform-backend/README.md).

```bash
npm ci
npm start          # http://localhost:4200
```

| Lệnh | Việc làm |
|---|---|
| `npm run lint` | kiểm tra mã nguồn và template |
| `npm test` | chạy Jest |
| `npm run build:prod` | build cho production vào `dist/` |
| `npm run gen:api` | sinh lại `src/app/core/api/schema.d.ts` từ `contracts/openapi.json`, chạy sau khi API thay đổi |

## Cấu trúc

```text
src/
├── app/
│   ├── core/          phần dùng chung: api (kiểu dữ liệu sinh tự động), services, interceptors,
│   │                  guards, components, directives, pipes, models, utils, i18n
│   ├── features/      mỗi mảng một thư mục: admin, auth, billing, gateway, identity,
│   │                  observability, support, webhooks, public
│   ├── layouts/       khung trang khi đã đăng nhập và khung của các trang đăng nhập
│   └── app.routes.ts  đường dẫn và quyền cần có của từng trang
├── environments/
└── styles.scss
nginx.conf             máy chủ web bên trong image
Dockerfile
```

## Môi trường

| Tệp | Dùng khi | API |
|---|---|---|
| `environment.ts` | `npm start` | `http://localhost:3000/api/v1`, có sẵn các tài khoản mẫu để đăng nhập nhanh |
| `environment.production.ts` | `npm run build:prod` và Docker | `/api/v1`, cùng địa chỉ với console, nên không cần CORS |

Địa chỉ trang công khai (`portalUrl`) được đưa vào image khi build bằng tham số `PORTAL_URL`.

## Docker

Image build ứng dụng bằng Node rồi phục vụ tệp tĩnh bằng nginx ở cổng 80. Nginx này chỉ trả tệp của console: `/api`, `/gw` và `/socket.io` do proxy phía trước chuyển tới backend. Vì vậy hãy chạy cả hệ thống từ thư mục gốc:

```bash
docker compose up -d --build     # http://localhost
```

Tệp có mã băm trong tên được trình duyệt giữ một năm. Mọi tệp khác, kể cả `index.html`, được hỏi lại mỗi lần, nên người dùng nhận bản mới ngay sau khi phát hành. Cách phát hành lên máy chủ nằm trong [hướng dẫn VPS](../docs/deploy-vps.md).
