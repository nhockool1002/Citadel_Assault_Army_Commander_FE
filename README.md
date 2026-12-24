# Công Thành: Thống Lĩnh Quân Đội — Frontend

Game xây thành và công thành, góc nhìn isometric 2.5D pixel art. Đây là bản khởi tạo giao diện: một thành trống với vài người dân, thanh tài nguyên, ngân khố, kho đồ và bảng nhiệm vụ hằng ngày. Kế hoạch tổng thể nằm ở issue #1.

## Chạy thử

```bash
npm install
npm run dev        # máy chủ phát triển
npm run build      # kiểm tra kiểu + đóng gói vào dist/
npm test           # kiểm thử logic game
```

Cần Node 22 trở lên.

## Đa nền tảng (web, APK, IPA)

Game là một ứng dụng web đóng gói bằng [Capacitor](https://capacitorjs.com) 8 để chạy trong vỏ Android và iOS. Cùng một mã nguồn cho cả ba nơi.

```bash
# Làm một lần trên máy có Android Studio / Xcode
npx cap add android
npx cap add ios          # chỉ trên macOS

npm run cap:android      # build web, đồng bộ, mở Android Studio
npm run cap:ios          # build web, đồng bộ, mở Xcode
```

Trước lần `cap add` đầu tiên, đổi `appId` trong `capacitor.config.ts` (đang là giá trị giữ chỗ). Thư mục `android/` và `ios/` sinh ra đang nằm trong `.gitignore`; bỏ dòng đó khi bạn muốn đưa dự án native vào repo.

Quy ước để mã luôn chạy được ở mọi nơi:

- **Chỉ gọi nền tảng qua `src/platform/`.** Lưu trữ, tạm dừng / quay lại, nút back đều đi qua interface `Platform`. Bản web dùng `localStorage`; bản native dùng plugin Preferences và App, chỉ được nạp khi chạy trong vỏ native.
- **Không tải gì từ mạng lúc chạy.** Phông chữ được đóng gói cùng ứng dụng (`@fontsource`), ảnh nằm trong `public/assets`, đường dẫn đều tương đối.
- **Kích thước HUD là biến CSS** (`--bar-h`, `--dock-w`, `--dock-h` trong `src/ui/hud.css`) và HUD chừa vùng an toàn (tai thỏ, thanh điều hướng) bằng `env(safe-area-inset-*)`.
- **Nhập liệu dùng Pointer Events**, không dựa vào hover; trên màn cảm ứng zoom bằng chụm ngón nên nút +/− được ẩn.
- `document.documentElement.dataset.platform` mang giá trị `web`, `android` hoặc `ios` nếu cần chỉnh giao diện riêng từng nơi.

## Đã có trong bản khởi tạo

- **Thành khởi đầu** dựng từ dữ liệu (`src/world/city.ts`): tường, hai cổng, nhà lãnh đạo, ba nhà dân, chợ, sông và hồ.
- **Dân đi lại** trong thành theo 8 hướng, bị nhà cửa che đúng trước sau.
- **Thanh tài nguyên:** ngân khố, lương thực, gỗ, đá, dân số trên sức chứa.
- **Khiên tân thủ** đếm ngược 24 giờ.
- **Thu thuế:** dân làm ba nghề (đánh cá, trồng trọt, săn bắn), thuế dồn theo thời gian kể cả khi rời game.
- **Kho đồ** đóng mở được, 16 ô, chạm để xem mô tả.
- **Nhiệm vụ hằng ngày** có tiến độ và nút nhận thưởng, làm mới lúc 00:00.
- **Sổ ngân khố:** số dư, thuế chờ thu, bảng thu nhập theo nghề.
- **Trang trại:** khu chăn nuôi có rào và sáu ô ruộng ở góc tây bắc thành. Gia cầm (gà, vịt, ngỗng) đẻ trứng để nhặt; gia súc (lợn, dê, bò, trâu) lớn dần và bán theo kg; bốn loại cây (rau cải, lúa, ngô, khoai lang) gieo rồi thu hoạch thành lương thực. Vật nuôi ăn lương thực; hết lương thực thì ngừng lớn và ngừng đẻ.
- **Cửa hàng:** nơi duy nhất mua vật nuôi, và là nơi bán trứng.
- Lưu cục bộ qua lớp nền tảng (`localStorage` trên web, Preferences trên native) cho tới khi có backend.

Chưa có: xây dựng, luyện binh, công thành, backend.

## Vòng chơi cốt lõi (dữ liệu giả lập bằng JSON)

Mọi con số của game nằm trong `src/data/*.json` và được gõ kiểu qua `src/game/data.ts`. Khi có backend, các tệp này là hình dạng dữ liệu mà API cần trả về.

- **Công trình** (`buildings.json`, `walls.json`): nhà chỉ huy, nhà dân, nhà luyện binh, kho. Chọn công trình, chạm vào bản đồ để đặt, rồi nâng cấp. Tường thành nâng theo chất liệu, cổng thành sửa bằng đá.
- **Dân** (`jobs.json`): phân dân vào nghề đánh cá, làm ruộng, săn bắn, đốn gỗ, đục đá. Dân đi tới đúng chỗ làm trên bản đồ; nhà hết chỗ thì dân không tăng nữa.
- **Quân đội** (`units.json`): luyện dân binh, giáo binh, cung thủ, khiên binh theo hàng đợi của nhà luyện binh; lính đứng gác trên tường.
- **Bot công thành** (`raids.json`): toán cướp tới theo lịch, có báo trước. Trận đánh do `src/sim/battle.ts` tính trước từ một hạt giống (cùng đầu vào thì cùng kết quả), màn hình chỉ phát lại. Vắng mặt khi bot tới thì trận được tính khi mở lại game.

Các con số cân bằng hiện là số tạm để chạy thử, chưa phải số chốt.

## Chinh phạt, binh chủng mới, mở rộng thành (nhánh `feature/conquest`)

- **Bot chủ động công thành**: hết khiên tân thủ 24 giờ, bot tự kéo tới theo từng đợt (`raids.json`). Trong 24 giờ đầu không có đợt nào; người chơi có thể tự "Khiêu chiến" để đánh sớm.
- **Xuất chinh**: chọn quân, hành quân tới trại bot, đánh, mang chiến lợi phẩm về. Quân đi vắng thì không giữ thành. Danh sách trại lấy qua `src/api/` (xem dưới).
- **Binh chủng mới** (`units.json`): kỵ binh (cần chuồng ngựa), tháp công thành và pháo hồng y (cần xưởng khí cụ).
- **Mở rộng thành** (`lands.json`): tường lùi ra +4, +8, +12, +16 ô khi đủ cấp nhà lãnh đạo, cấp nhà luyện binh và vàng trong ngân khố.
- **Màu cờ và quân phục** (`colours.json`): tô lại lính và cờ bằng code (`src/engine/tint.ts`), không cần thêm ảnh.

### Cờ hiệu và Kim ngân

Lần đầu vào game, người chơi bắt buộc chọn hình trên cờ (`emblems.json`), màu cờ và màu quân phục; xác nhận rồi thì cố định. Đổi lại cần vật phẩm Lệnh đổi kỳ hiệu, mua bằng Kim ngân (`premium_shop.json`). Kim ngân chỉ đến từ server qua `GameApi.listGrants()` (nạp, sự kiện, quà quản trị); để thử, thêm một dòng vào `src/api/mock/grants.json`.

### Hướng dẫn tân thủ và ước tính trận

`tutorial.json` là chuỗi 9 bước dẫn người chơi mới qua 24 giờ khiên (thu thuế, xây nhà, giao việc, luyện lính, hạ trại đầu tiên, đánh lui một đợt cướp). Bước hiện tại luôn hiện trên thanh trạng thái. Trước khi xuất quân hoặc khiêu chiến, game chạy thử 24 trận để hiện ước tính thắng.

### Backend: giả lập và thật

Game nói chuyện với server qua `GameApi` (`src/api/types.ts`). Có hai bản:

- **Giả lập** (`src/api/mock.ts`, mặc định): tài khoản, thành và ví Kim ngân lưu trên máy. Dùng để phát triển và chạy thử không cần mạng.
- **Thật** (`src/api/http.ts`): dev1002-api-center, workspace `gamecongthanh`. Bật bằng `VITE_BACKEND=live`.

Mọi lời gọi tới api-center phải ký HMAC bằng `app_secret`. Khoá này không được nằm trong game (bundle web hay APK đều đọc được), nên game gọi **cổng ký** `api/gc.ts` (Vercel Function tại `/api/gc`); cổng ký thêm chữ ký ở phía server rồi chuyển tiếp. Cổng chỉ chuyển 12 đường dẫn của game và từ chối origin lạ.

Khai báo trên Vercel (Project Settings → Environment Variables), xem `.env.example`:

| Biến | Ai đọc | Ghi chú |
|---|---|---|
| `GAMECONGTHANH_APP_ID` | cổng ký | lấy ở Admin Dashboard → Apps → gamecongthanh |
| `GAMECONGTHANH_APP_SECRET` | cổng ký | bí mật; không commit, không đặt tiền tố `VITE_` |
| `GAMECONGTHANH_API_BASE_URL` | cổng ký | `https://dev100-api-center.nhutnm.id.vn/api/v1/gamecongthanh` |
| `VITE_BACKEND` | game | `live` để dùng backend thật; cần build lại sau khi đổi |
| `VITE_API_URL` | game | chỉ cho bản APK/IPA: địa chỉ đầy đủ của cổng ký |

Chạy trên máy với backend thật: sao `.env.example` thành `.env.local`, điền giá trị, rồi `npm run dev` (Vite tự phục vụ cổng ký ở `/api/gc`).

### Người chơi đánh nhau và server kiểm trận

- **PvP** (bảng Xuất chinh): xem các thành lân cận, do thám, tấn công, bảng xếp hạng theo cúp. Luật nằm ở `src/game/pvp.ts` và `src/data/pvp.json`. Server là trọng tài: nó dựng trận từ hai thành nó đang lưu, chạy mô phỏng, sửa cả hai thành; game chỉ phát lại. Bản giả lập có 8 thành hàng xóm để chơi thử. Bản live cần các API ở `docs/api-orders/gamecongthanh_api_orders_batch2_pvp.md`.
- **Kiểm trận:** mô phỏng đã có bản Go (`battlesim`, repo Dev1002-API-CENTER). `tools/battle_vectors.ts` sinh 240 trận tham chiếu ở `docs/battle-sim/vectors.json`; bản Go phải khớp tất cả. Đổi mô phỏng hay `units.json` thì sinh lại và cập nhật bên Go.
- **Menu DEV:** `VITE_DEV_MENU=1` (hoặc `npm run dev`) hiện nút DEV với bốn lối tắt: +9.999 vàng, +100 quân, +100 dân, hoàn thành công trình. Tắt trước khi mở cho người chơi.

Chi tiết từng API: [`docs/api.md`](docs/api.md) và [`docs/api-orders/`](docs/api-orders/gamecongthanh_api_orders.md).

### Cân bằng

`npx vite-node tools/balance.ts` đo tỉ lệ thắng của đội hình tham chiếu trước từng đợt bot và từng trại, kèm tỉ lệ khi người chơi yếu hơn hoặc mạnh hơn 25%. Thêm `-- --write` để lưu đội hình bot được đề xuất (mục tiêu 70%) vào JSON.

## Cấu trúc

```
src/
  engine/   phép chiếu isometric, bảng màu 75 màu, số ngẫu nhiên có hạt giống, nạp tài nguyên
  world/    mô hình thành dạng lưới ô, người dân và tìm đường
  render/   vẽ nền, sắp lớp trước sau, vẽ nhân vật, khung hình pixel phóng nguyên lần
  game/     dữ liệu game, trạng thái và luật kinh tế (hàm thuần, nhận thời gian từ ngoài), lưu trữ
  platform/ lớp trừu tượng nền tảng: web và Capacitor (Android, iOS)
  ui/       HUD, các bảng, biểu tượng pixel
tests/      kiểm thử cho game/state.ts và game/farm.ts
public/assets/
  sprites/     58 sprite: nhà, tường, cổng, cây, đạo cụ, khí cụ công thành, thuyền + sprites.json
  characters/  chars.png: 27 bộ trang phục × 8 hướng × 8 khung hình + chars.json
  farm/        animals.png: 7 loài × 2 khung hình; crops.png: 4 loại cây × 3 giai đoạn; farm.json
tools/      script dựng lại tài nguyên
prototype/  bản dựng thử trận công thành (một file HTML), giữ làm tham khảo
```

Hai quy ước đáng nhớ:

- `src/game/state.ts` không gọi `Date.now()` hay `Math.random()`. Thời gian được truyền vào, để sau này cùng mã chạy được trên server.
- Mọi sprite nằm trên lưới pixel, một ô là 64×32 px. Khung hình được dựng ở tỉ lệ 1:1 rồi phóng theo bội số nguyên, nên không bật làm mịn ảnh.

## Tài nguyên hình ảnh

- **Nhân vật** (`public/assets/characters/chars.png`): dựng bằng `tools/bake_chars.py` từ khung người mẫu trong `tools/mannequins/`. Khung lấy từ [nb3-pixel-character-craft](https://github.com/cayden970207/nb3-pixel-character-craft), thư mục `mannequins/`, giấy phép CC0 1.0. Trang phục do script tô lên.

  ```bash
  cd tools && python3 bake_chars.py .   # cần Pillow; ghi chars.png và chars.json
  ```

- **Nhà, tường, cây, khí cụ** (`public/assets/sprites/`): xuất từ mã vẽ trong `prototype/index.html` bằng `tools/export_sprites.py` (cần Playwright và một máy chủ tĩnh ở cổng 8765 phục vụ thư mục gốc repo). Mỗi mục trong `sprites.json` ghi kích thước ảnh, điểm neo `ax, ay` so với góc xa của chân đế, và chân đế `fw × fh` tính theo ô.

- **Vật nuôi và cây trồng** (`public/assets/farm/`): vẽ hoàn toàn bằng mã trong `tools/bake_farm.py`, không dùng ảnh ngoài. Thêm loài mới là thêm một hàm vẽ và một dòng trong danh sách.

  ```bash
  python3 tools/bake_farm.py public/assets/farm   # cần Pillow
  ```

- **Lính:** lính thủ thành là biến thể 24, lính địch 25, tướng địch 26 trong `chars.png`. Giáo, khiên, cung được vẽ chồng bằng mã trong `src/render/characters.ts`.

## Bản dựng thử

`prototype/index.html` là hoạt cảnh trận công thành đã làm trước đó: quân địch dàn trận, thang, xe húc, xe công thành, máy bắn đá, lửa, lính thủ thành phản công. Mở qua một máy chủ tĩnh (không mở trực tiếp bằng `file://`). Logic trong đó chỉ để trình diễn, chưa tất định; phần vẽ là thứ dùng lại được.
