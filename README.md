# Bình chọn cây thông đẹp nhất

Web bình chọn cho cuộc thi trang trí cây thông Noel, chạy trên Cloudflare Workers + Durable Objects.

- Mỗi người chọn tên mình trong danh sách và có **1 phiếu**.
- **Không được bình chọn cho đội của mình.**
- Mỗi tên và mỗi thiết bị chỉ vote được một lần.
- Trang quản trị (`/#admin`): tải ảnh cây thông từng đội, mở/đóng cổng vote, ẩn/công bố kết quả, xóa phiếu bị mạo danh.

## Cài đặt

Cần Node.js 22.19+.

```bash
npm install
cp src/teams.example.js src/teams.js   # rồi điền danh sách đội và thành viên thật
echo "ADMIN_PASSWORD=mat-khau-local" > .dev.vars
npm run dev
```

`src/teams.js` (danh sách thật) không được đưa lên git.

## Deploy

```bash
npx wrangler secret put ADMIN_PASSWORD
npm run deploy
```

## Cấu trúc

- `src/worker.js` — API `/api/vote`, `/api/teams`, `/api/photo/:id` và Durable Object `VoteStore` lưu phiếu, ảnh.
- `public/app.js` — giao diện bình chọn, kết quả và quản trị.
- `public/trees.js` — 10 cây thông minh họa (khi đội chưa có ảnh).
