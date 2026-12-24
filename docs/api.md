# Hợp đồng API giữa game và backend

Frontend chỉ nói chuyện với server qua interface `GameApi` trong `src/api/types.ts`. Hiện `src/api/mock.ts` trả lời thay server. Backend cần hiện thực đúng các lời gọi dưới đây; khi đó chỉ viết thêm một bản HTTP của `GameApi` và đổi một dòng trong `src/api/index.ts`.

Backend thật đã chạy: dev1002-api-center, workspace `gamecongthanh`. Game gọi qua cổng ký `api/gc.ts` (`/api/gc?path=<đường dẫn>`), cổng ký thêm bốn header App Sign rồi chuyển tiếp; khoá ký chỉ nằm ở server. Mọi lời gọi sau khi đăng nhập kèm header `Authorization: Bearer <token>`; token hết hạn thì game tự đổi bằng refresh token. Thời gian là mili giây Unix. Thân yêu cầu và trả lời là JSON.

| `GameApi` | REST đề xuất | Trả về |
| --- | --- | --- |
| `register(input)` | `POST /auth/register` `{ username, email, password, display_name? }` | `Session` (user, access_token, refresh_token, first_login) |
| `login(input)` | `POST /auth/login` `{ login, password }` | `Session` |
| `resume()` | `POST /auth/refresh` `{ refresh_token }` | cặp token mới; client giữ refresh token trên máy |
| `logout(session)` | `POST /auth/logout` `{ refresh_token }` | `{ logged_out }` |
| `serverTime()` | `GET /time` | `number` |
| `loadCity(session)` | `GET /city` | `{ city: { revision, state } }`, `city: null` với người chơi mới |
| `saveCity(session, state)` | `PUT /city` `{ state, base_revision }` | `{ revision }`; `409` khi thiết bị khác đã lưu trước |
| `listCamps(session)` | `GET /camps` | `CampDef[]` |
| `syncWallet(session)` | `GET /wallet`, rồi `POST /wallet/grants/claim` cho từng khoản chờ | số dư Kim ngân và các khoản vừa nhận |
| `buyPremiumItem(session, item)` | `POST /shop/premium/buy` `{ item, quantity }` | `{ kim_ngan, item, owned }` |
| `setIdentity(session, pick)` | `POST /city/identity` `{ emblem, flag, uniform }` | `{ colours, identity_locked, identity_tokens_left }` |
| `submitBattle(session, claim)` | `POST /battles` `BattleClaim` | `{ accepted }` |

Bản yêu cầu chi tiết từng API theo Order Format của dev1002-api-center: [`api-orders/gamecongthanh_api_orders.md`](api-orders/gamecongthanh_api_orders.md). Đăng nhập bằng Google và Apple sẽ bổ sung sau.

## Kiểu dữ liệu

- `GameState`: `src/game/state.ts`. Toàn bộ thành của một người chơi, JSON thuần.
- `CampDef`: `src/game/expedition.ts`. Mẫu ở `src/api/mock/camps.json`.
- `Grant { id, kimNgan, reason }`: `src/game/city.ts`. Mỗi `id` chỉ được cộng một lần.
- `BattleClaim { kind, input, winner, ticks }`: `src/api/types.ts`. `input` là `BattleInput` của `src/sim/battle.ts`.

## Những gì server phải tự quyết

Bản mock tin client; server thật thì không. Thứ tự nên làm:

1. **Trận đánh.** `src/sim/battle.ts` là hàm thuần, tất định: cùng `BattleInput` thì cùng kết quả trên mọi máy. Server chạy lại `simulate(input)` và so `winner`, `ticks`. Bước sau: server tự dựng `input` từ dữ liệu của nó (quân, cổng, hạt giống) thay vì nhận từ client.
2. **Kim ngân.** Số dư và việc mua bằng Kim ngân phải do server giữ. Hiện `kimNgan` nằm trong `GameState` cho tiện chạy thử.
3. **Đồng hồ.** Khiên 24 giờ, thời gian xây, luyện, hành quân phải tính theo `serverTime()`. Logic game đã nhận `now` làm tham số, nên chỉ cần truyền giờ server vào.
4. **Luật chơi.** Toàn bộ `src/game/` là hàm thuần trên `GameState`, không đụng DOM hay đồng hồ, nên chạy lại được nguyên vẹn trên server Node. Khi đó `saveCity` nên thay bằng các lệnh nhỏ (xây, luyện, xuất quân) để server tự áp luật.
5. **Cờ hiệu.** Cờ và quân phục khoá theo tài khoản (`identityLocked`); đổi lại phải trừ vật phẩm ở server.

## Dữ liệu cân bằng

Các tệp `src/data/*.json` (công trình, binh chủng, bot, đất, màu, hình cờ, hướng dẫn tân thủ, cửa hàng Kim ngân) là cấu hình game. Server nên giữ bản gốc và phát cho client, để chỉnh cân bằng không cần phát hành lại ứng dụng.
