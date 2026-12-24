# Order Format — Yêu Cầu Phát Triển API Mới (đợt 2: PvP)

| Thông tin | Giá trị |
|---|---|
| Ứng dụng | Citadel Assault Army Commander (`gamecongthanh`) |
| Base URL | `https://dev100-api-center.nhutnm.id.vn/api/v1/gamecongthanh` |
| Người yêu cầu | Nhut (nhockool1002) |
| Ngày yêu cầu | 24/12/2026 |

Đợt 2 gồm 4 API mới cho người chơi đánh nhau, và 4 thay đổi trên API đã có (mục cuối). Frontend đã làm xong phần của mình trên `main`, chạy được với backend giả lập; phần live chờ các API này.

| # | Mã API | Method | Đường dẫn | Xác thực |
|---|---|---|---|---|
| 01 | `LIST_RIVALS` | GET | `/world/players` | App Sign + User JWT |
| 02 | `SCOUT_PLAYER` | POST | `/world/scout` | App Sign + User JWT |
| 03 | `ATTACK_PLAYER` | POST | `/world/attack` | App Sign + User JWT |
| 04 | `GET_RANKING` | GET | `/ranking` | App Sign + User JWT |

---

# 01. LIST_RIVALS

## 1. Thông tin định danh API

- **Mã API đề xuất**: `LIST_RIVALS`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/world/players`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Danh sách người chơi khác để do thám và tấn công (bảng Xuất chinh).
Server chọn tối đa 8 người có lực lượng (power) gần với người gọi nhất, bỏ chính người gọi và các tài khoản chưa tạo thành. Người đang có khiên vẫn hiện, kèm shieldUntil để game khoá nút tấn công.
power tính từ quân đang ở nhà trong thành server lưu: tổng count × (hp + attack × 5) theo cấp binh chủng, chia 10, làm tròn (hàm squadPower, src/game/pvp.ts).
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "players": [
    { "id": "uuid", "name": "Lý Thường", "cityName": "Thành Thăng Long", "level": 2, "power": 259, "trophies": 320, "colours": { "emblem": "sun", "flag": "crimson", "uniform": "azure" }, "shieldUntil": 0 }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
name là display_name. level là cấp nhà lãnh đạo. shieldUntil là mili giây Unix, 0 nếu không có khiên. Tên trường giữ đúng như mẫu vì game đọc thẳng.
```

---

# 02. SCOUT_PLAYER

## 1. Thông tin định danh API

- **Mã API đề xuất**: `SCOUT_PLAYER`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/world/scout`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Do thám một thành trước khi đánh: xem quân giữ thành, tường, cổng và kho. Dữ liệu lấy từ thành server đang lưu của mục tiêu.
Game dùng kết quả này để ước tính tỉ lệ thắng trước khi người chơi bấm tấn công.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| target_id | string | Có | UUID người chơi khác của app gamecongthanh | Thành cần do thám |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "rival": { "id": "uuid", "name": "Lý Thường", "cityName": "Thành Thăng Long", "level": 2, "power": 259, "trophies": 320, "colours": { "emblem": "sun", "flag": "crimson", "uniform": "azure" }, "shieldUntil": 0 },
  "wallLevel": 2,
  "gateHp": 520,
  "army": [ { "unit": "militia", "level": 1, "count": 8 }, { "unit": "archer", "level": 2, "count": 4 } ],
  "stores": { "gold": 900, "food": 300, "wood": 200, "stone": 150 },
  "exposedCivilians": 0
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Không tìm thấy người chơi hoặc người đó chưa có thành | 404 | "Không tìm thấy thành này." |
| Do thám quá 10 lần mỗi giờ | 429 | "Do thám quá nhiều, vui lòng thử lại sau." |

## 6. Ghi chú thêm

```
army chỉ gồm quân đang ở nhà (không tính quân đang xuất chinh). exposedCivilians = dân số trừ sức chứa nhà, không âm (hàm defenceOf, src/game/pvp.ts).
```

---

# 03. ATTACK_PLAYER

## 1. Thông tin định danh API

- **Mã API đề xuất**: `ATTACK_PLAYER`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/world/attack`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Người chơi mang quân công thành người khác. SERVER LÀ TRỌNG TÀI: tự dựng trận từ thành của hai bên mà server đang lưu, tự chạy mô phỏng (package battlesim), rồi tự sửa cả hai thành. Game chỉ nhận kết quả và phát lại.
Các bước, trong một transaction, khoá cả hai thành theo thứ tự user_id để tránh deadlock:
1. Kiểm tra: mục tiêu không có khiên; người đánh không đang xuất chinh và không đang bị công thành; chưa đánh cùng mục tiêu trong 30 phút; có đủ quân như squads gửi lên; có ít nhất một lính không phải khí cụ.
2. Dựng BattleInput: attackers = squads với cấp binh chủng của người đánh; defenders, gateHp, exposedCivilians lấy từ thành mục tiêu; cover theo cấp tường mục tiêu; ram = nhà luyện binh người đánh từ cấp 2; ladders = max(1, min(3, số bộ binh / 6)); seed do server sinh ngẫu nhiên.
3. Chạy battlesim.Simulate.
4. Người đánh: trừ lính chết; nếu thắng cộng chiến lợi phẩm (không vượt sức chứa kho); cộng hoặc trừ cúp; khiên tân thủ kết thúc ngay (shieldUntil = bây giờ).
5. Mục tiêu: trừ lính chết, máu cổng = kết quả trận, trừ đúng phần bị lấy, cộng hoặc trừ cúp; nếu thua được khiên 4 giờ.
6. Tăng revision của cả hai thành; lưu một bản ghi trận cho mỗi bên (role attack / defence).
Chiến lợi phẩm khi thắng: 20% vàng và mỗi loại tài nguyên của mục tiêu, tổng không quá 40 đơn vị cho mỗi lính còn sống (không tính khí cụ); vượt thì giảm đều theo tỉ lệ. Cúp: người thắng nhận clamp(20 + (cúp người thua − cúp người thắng) / 20, 5, 40), người thua mất 10, không âm.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| target_id | string | Có | UUID người chơi khác | Thành bị đánh |
| squads | object | Có | Khoá là mã binh chủng, giá trị là số nguyên >= 0; tổng tối đa 600 | Quân mang đi, VD { "spearman": 20, "archer": 8 } |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "input": { "seed": 123456, "defenders": [], "attackers": [], "gateHp": 520, "cover": 0.42, "ram": true, "ladders": 2, "exposedCivilians": 0 },
  "winner": "attacker",
  "ticks": 87,
  "loot": { "gold": 180, "food": 60, "wood": 40, "stone": 30 },
  "trophies": 22,
  "rival_level": 2,
  "report": { "id": "uuid", "at": 1798088400000, "role": "attack", "rivalName": "Lý Thường", "won": true, "lost": { "spearman": 3 }, "enemyKilled": 12, "enemyTotal": 18, "loot": { "gold": 180, "food": 60, "wood": 40, "stone": 30 }, "trophies": 22 },
  "city": { "version": 3, "revision": 44, "state": { "...": "thành của người đánh sau trận" } }
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Mục tiêu không tồn tại hoặc chưa có thành | 404 | "Không tìm thấy thành này." |
| Mục tiêu đang có khiên / vừa bị chính người này đánh / người đánh đang xuất chinh hoặc đang bị công thành | 409 | Một trong: "Thành này đang có khiên", "Vừa đánh thành này, chờ thêm", "Quân đang xuất chinh", "Thành đang bị tấn công" |
| Không đủ quân hoặc không có lính nào | 422 | "Không đủ quân" / "Chọn ít nhất một lính" |
| Đánh quá 6 trận mỗi giờ | 429 | "Xuất quân quá nhanh, vui lòng thử lại sau." |

## 6. Ghi chú thêm

```
Luật viết sẵn dưới dạng hàm thuần ở src/game/pvp.ts của repo FE (attackBlocker, pvpInput, pvpLoot, trophyChange, resolvePvp, applyAttack) và có test ở tests/pvp.test.ts: bản Go nên làm đúng theo đó. Số liệu ở src/data/pvp.json. trophies trong response là số cúp thay đổi của người đánh (âm khi thua). Game sau khi phát lại trận sẽ thay thành của mình bằng city trả về. Người bị đánh đang online sẽ nhận 409 ở lần PUT_CITY kế tiếp và tự tải lại.
```

---

# 04. GET_RANKING

## 1. Thông tin định danh API

- **Mã API đề xuất**: `GET_RANKING`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/ranking`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Bảng xếp hạng theo số cúp, hạng của người gọi, và các trận PvP gần đây của người gọi (cả trận đi đánh lẫn trận bị đánh), để người chơi biết mình bị ai tấn công lúc vắng mặt.
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "top": [ { "rank": 1, "id": "uuid", "name": "Quang Trung", "cityName": "Thành Phú Xuân", "level": 3, "trophies": 615, "me": false } ],
  "me": { "rank": 9, "id": "uuid", "name": "Kang", "cityName": "Thành mới", "level": 1, "trophies": 0, "me": true },
  "reports": [ { "id": "uuid", "at": 1798088400000, "role": "defence", "rivalName": "Lý Thường", "won": false, "lost": { "militia": 4 }, "enemyKilled": 6, "enemyTotal": 20, "loot": { "gold": 90, "food": 30, "wood": 0, "stone": 0 }, "trophies": -10 } ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
top tối đa 50 dòng, đồng hạng xếp theo thời điểm đạt số cúp sớm hơn. reports tối đa 20 trận mới nhất. Với role defence: loot là phần bị lấy, lost là lính của người gọi đã chết.
```

---

# Thay đổi trên API đã có

## A. SUBMIT_BATTLE: server tự kiểm trận (đã gộp vào `main`)

Commit `4917f0d` trên `main` của repo Dev1002-API-CENTER, không cần làm thêm; ghi lại ở đây để đợt 2 dùng tiếp:

- Package `battlesim`: bản Go của `src/sim/battle.ts`, khớp cả 240 trận tham chiếu sinh từ bản TypeScript (người thắng, số nhịp, máu cổng, ai sống ai chết, máu từng đơn vị, toàn bộ nhật ký sự kiện).
- `SUBMIT_BATTLE` chạy lại mô phỏng từ `input`; `winner` hoặc `ticks` lệch thì trả `accepted: false`. Thêm ba cột `accepted`, `server_winner`, `server_ticks` vào bảng `battles` và lỗi `CITADEL_BATTLE_INPUT_INVALID` (422).
- `ATTACK_PLAYER` ở trên dùng chính package này.

Khi mô phỏng hoặc `units.json` ở FE đổi: chạy `npx vite-node tools/battle_vectors.ts` ở repo FE, chép `docs/battle-sim/vectors.json` và số liệu binh chủng sang `battlesim/`, sửa cho test qua.

## B. GET_CITY / PUT_CITY: thêm `trophies` vào nhóm trường server giữ

Cúp do server quyết qua `ATTACK_PLAYER`. `applyServerTruth` cần ghi đè `state.trophies` như đang làm với `kimNgan`.

## C. PUT_CITY: chặn thành bịa

PvP chỉ công bằng khi không ai tự sửa được quân và kho của mình. `PUT_CITY` hiện nhận nguyên khối do game gửi. Đề nghị từ chối (422 `CITADEL_CITY_IMPLAUSIBLE`, "Dữ liệu thành không hợp lệ.") khi bản mới so với bản server đang lưu vi phạm một trong các điều sau:

- Cấp công trình, cấp tường, cấp binh chủng vượt mức tối đa (3, 4, 3); số công trình mỗi loại vượt `max` trong `buildings.json`; `land` vượt 4.
- Tài nguyên vượt sức chứa theo cấp kho chứa.
- Tổng quân tăng nhiều hơn số lính luyện được trong khoảng thời gian giữa hai lần lưu (theo hàng đợi của cấp nhà luyện binh và `trainSec` nhỏ nhất).
- Vàng tăng nhiều hơn mức thu thuế tối đa trong khoảng đó cộng chiến lợi phẩm lớn nhất có thể từ số trận đã `SUBMIT_BATTLE` được chấp nhận.
- `tutorialStep` giảm, hoặc `stats` giảm.

Đây là lớp chặn tạm. Hướng dứt điểm là thay `PUT_CITY` bằng các lệnh nhỏ (xây, luyện, xuất quân) để server tự áp luật; toàn bộ luật đã là hàm thuần trong `src/game/` của repo FE.

**Làm mục C sau cùng và có công tắc bật/tắt** (cấu hình của app, mặc định tắt): game đang ở giai đoạn DEV và cần menu DEV để thử.

Lưu ý: bản FE hiện có menu DEV (cộng vàng, quân, dân, hoàn thành công trình) bật bằng `VITE_DEV_MENU=1`. Khi mục C được bật trên server, các nút đó sẽ bị từ chối lúc lưu; cần tắt menu trước khi mở cho người chơi.

## D. GET_WALLET: trả thêm kho vật phẩm cao cấp

Thêm `"inventory": { "identity_token": 1 }` vào response, để game hiện đúng số Lệnh đổi kỳ hiệu sau khi đăng nhập ở máy khác.

## E. API mới cho giai đoạn DEV: `DEV_RESET_PLAYER`

`POST /dev/reset` (App Sign + User JWT), không tham số, trả `{ "reset": true }`. Xoá toàn bộ dữ liệu game của chính người gọi để chơi lại từ đầu: thành, cờ hiệu (mở khoá lại), Kim ngân và các khoản cấp, kho vật phẩm cao cấp, cúp, lịch sử trận; giữ nguyên tài khoản đăng nhập. Lần `GET_CITY` sau đó trả `city: null`, lần `LOGIN` sau đó trả `first_login: true`.

Chỉ bật khi app ở chế độ DEV (cùng công tắc với mục C, hoặc một cấu hình riêng); khi tắt trả 403. Hiện nút "Xoá dữ liệu người chơi" trong menu DEV của game chỉ ghi đè thành bằng một thành mới qua `PUT_CITY`, nên cờ hiệu, Kim ngân, cúp và mốc khiên 24 giờ vẫn còn.

---
_Gửi file này cho đội ngũ dev1002-api-center để được triển khai._
