# Công Thành: Thống Lĩnh Quân Đội

Game chiến thuật thời gian thực chủ đề cổ trang, chơi trên trình duyệt máy tính (chuột và bàn phím).

- **Chơi một mình**: đánh với tối đa 12 máy (Dễ, Trung bình, Khó, Cực khó), chia đội tuỳ ý, 15 bản đồ, 4 thế lực.
- **Chơi qua mạng**: chờ backend (xem `docs/api-orders/gamecongthanh_api_orders_batch3_rts.md`).

## Chạy

```bash
npm install
npm run dev          # http://localhost:5173, có menu DEV
npm test             # kiểm thử mô phỏng
npm run build        # bản phát hành vào dist/
npx vite-node tools/league.ts   # cho các thế lực đấu nhau để xem cân bằng
```

Đặt `VITE_DEV_MENU=1` khi build để bật menu DEV (thêm tài nguyên, xong ngay, thêm quân, tắt sương mù, thắng ngay).
Đặt một file nhạc vào `public/music/theme.mp3` để thay nhạc nền tổng hợp.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/rts/sim.ts` | Mô phỏng trận: chỉ tiến theo lệnh, không đọc đồng hồ hay màn hình, nên cùng lệnh thì cùng kết quả (nền cho lưu trận, xem lại, chơi mạng) |
| `src/rts/ai.ts` | Máy chơi |
| `src/rts/map.ts` | 15 bản đồ sinh từ công thức |
| `src/rts/data.ts` | Mọi con số: quân, công trình, thế lực, mức máy |
| `src/rts/view.ts`, `game.ts`, `menu.ts` | Vẽ, điều khiển, trình đơn |
| `src/engine/sound.ts`, `src/rts/voice.ts` | Nhạc và tiếng tổng hợp, tiếng đáp của quân |
| `tools/bake_*.py` | Dựng hình từ hình gốc |
| `api/gc.ts` | Cổng ký App Sign (dùng lại khi làm chơi mạng) |
