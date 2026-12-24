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

Tự động: mỗi lần push lên `main`, GitHub Actions (`.github/workflows/deploy.yml`) chạy `wrangler deploy`. Cũng có thể chạy tay ở tab Actions.

Secret của repo (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN` — token mẫu "Edit Cloudflare Workers".
- `CLOUDFLARE_ACCOUNT_ID`
- `TEAMS_JS_B64` — base64 của `src/teams.js` thật. Đổi danh sách đội thì cập nhật:
  `base64 -i src/teams.js | gh secret set TEAMS_JS_B64 -R quangthang0502/christmas-tree-vote`

`ADMIN_PASSWORD` đặt thẳng trên Cloudflare (Workers & Pages → `caythong` → Settings → Variables and Secrets, loại **Secret**), chỉ cần làm một lần; deploy không xoá nó (`keep_vars: true`). Hoặc bằng lệnh:

```bash
npx wrangler secret put ADMIN_PASSWORD
```

Deploy tay từ máy: `npm run deploy`.

## Danh sách đội và nhân sự

`src/teams.js` (secret `TEAMS_JS_B64`) là danh sách **ban đầu**. Sửa hằng ngày thì làm ở trang quản trị (`/#admin`): thêm, sửa, xóa người; sửa tên đội và nhóm. Từ lần sửa đầu tiên, danh sách lưu trong Durable Object được dùng, deploy không ghi đè và đổi `TEAMS_JS_B64` không còn tác dụng.

## Cấu trúc

- `src/worker.js` — API `/api/vote`, `/api/teams`, `/api/photo/:id` và Durable Object `VoteStore` lưu phiếu, ảnh.
- `public/app.js` — giao diện bình chọn, kết quả và quản trị.
- `public/trees.js` — 10 cây thông minh họa (khi đội chưa có ảnh).
