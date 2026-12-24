# Order Format — Yêu Cầu Phát Triển API Mới

| Thông tin | Giá trị |
|---|---|
| Ứng dụng | Citadel Assault Army Commander (`gamecongthanh`) |
| Base URL | `https://dev100-api-center.nhutnm.id.vn/api/v1/gamecongthanh` |
| Người yêu cầu | Nhut (nhockool1002) |
| Ngày yêu cầu | 24/12/2026 |

Bộ yêu cầu đợt 1 cho game Công Thành: 14 API, mỗi API điền đủ 6 mục của Order Format. Hợp đồng phía game nằm ở `docs/api.md` và `src/api/types.ts` của repo `Citadel_Assault_Army_Commander_FE`.

| # | Mã API | Method | Đường dẫn | Xác thực |
|---|---|---|---|---|
| 01 | `REGISTER` | POST | `/auth/register` | App Sign |
| 02 | `LOGIN` | POST | `/auth/login` | App Sign |
| 03 | `REFRESH_TOKEN` | POST | `/auth/refresh` | App Sign |
| 04 | `LOGOUT` | POST | `/auth/logout` | App Sign + User JWT |
| 05 | `GET_SERVER_TIME` | GET | `/time` | App Sign |
| 06 | `GET_CITY` | GET | `/city` | App Sign + User JWT |
| 07 | `PUT_CITY` | PUT | `/city` | App Sign + User JWT |
| 08 | `SET_IDENTITY` | POST | `/city/identity` | App Sign + User JWT |
| 09 | `GET_CAMPS` | GET | `/camps` | App Sign + User JWT |
| 10 | `GET_WALLET` | GET | `/wallet` | App Sign + User JWT |
| 11 | `CLAIM_GRANT` | POST | `/wallet/grants/claim` | App Sign + User JWT |
| 12 | `BUY_PREMIUM_ITEM` | POST | `/shop/premium/buy` | App Sign + User JWT |
| 13 | `SUBMIT_BATTLE` | POST | `/battles` | App Sign + User JWT |
| 14 | `ADMIN_GRANT_KIM_NGAN` | POST | `/admin/wallet/grant` | App Sign + User JWT |

Quy ước chung cho cả bộ:

- Thời điểm trong dữ liệu game là mili giây Unix (số), trừ `created_at` của user theo chuẩn có sẵn của api-center.
- Kim ngân, cờ hiệu và khiên tân thủ do server giữ; game chỉ hiển thị.
- Mã lỗi nghiệp vụ đề xuất tiền tố `CITADEL_`.

---

# 01. REGISTER

## 1. Thông tin định danh API

- **Mã API đề xuất**: `REGISTER`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/auth/register`
- **Mức xác thực cần dùng**:
  - [x] Chỉ chữ ký ứng dụng (**App Sign**)
  - [ ] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Tạo tài khoản người chơi mới và trả token luôn để vào game ngay. Server tạo sẵn ví Kim ngân với số dư 0.
Chưa tạo thành ở bước này: thành được tạo khi game gọi PUT_CITY lần đầu.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| username | string | Có | 3-20 ký tự, chữ/số/gạch dưới, không trùng | Tên đăng nhập |
| email | string | Có | Tối đa 120 ký tự, đúng dạng email, không trùng | Email, dùng khi quên mật khẩu |
| password | string | Có | 6-64 ký tự | Mật khẩu |
| display_name | string | Không | 1-24 ký tự | Tên hiển thị; bỏ trống thì lấy username |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "user": { "id": "uuid", "username": "kang", "email": "kang@example.com", "display_name": "Kang", "created_at": "2026-12-24T05:00:00Z" },
  "access_token": "...",
  "refresh_token": "...",
  "expires_in": 3600,
  "first_login": true
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Tên đăng nhập đã có người dùng | 409 | "Tên đăng nhập này đã có người dùng." |
| Email đã được đăng ký | 409 | "Email này đã được đăng ký." |

## 6. Ghi chú thêm

```
Cùng cơ chế với REGISTER của motobrawl. `first_login` luôn là true ở API này.
```

---

# 02. LOGIN

## 1. Thông tin định danh API

- **Mã API đề xuất**: `LOGIN`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/auth/login`
- **Mức xác thực cần dùng**:
  - [x] Chỉ chữ ký ứng dụng (**App Sign**)
  - [ ] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Đăng nhập bằng username hoặc email + mật khẩu.
`first_login` là true khi tài khoản chưa chọn cờ hiệu (chưa gọi SET_IDENTITY lần nào): game dựa vào đó để bắt người chơi chọn hình trên cờ, màu cờ, màu quân phục trước khi vào thành.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| login | string | Có | 3-120 ký tự | Username hoặc email |
| password | string | Có | 6-64 ký tự | Mật khẩu |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "user": { "id": "uuid", "username": "kang", "email": "kang@example.com", "display_name": "Kang", "created_at": "2026-12-24T05:00:00Z" },
  "access_token": "...",
  "refresh_token": "...",
  "expires_in": 3600,
  "first_login": false
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Sai tên đăng nhập hoặc mật khẩu | 401 | "Sai tên đăng nhập hoặc mật khẩu." |
| Tài khoản bị khoá | 423 | "Tài khoản đã bị khoá." |

## 6. Ghi chú thêm

```
Không có.
```

---

# 03. REFRESH_TOKEN

## 1. Thông tin định danh API

- **Mã API đề xuất**: `REFRESH_TOKEN`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/auth/refresh`
- **Mức xác thực cần dùng**:
  - [x] Chỉ chữ ký ứng dụng (**App Sign**)
  - [ ] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Đổi refresh_token còn hạn lấy cặp token mới, có xoay vòng (token cũ mất hiệu lực). Game gọi khi access_token hết hạn để người chơi không phải đăng nhập lại.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| refresh_token | string | Có |  | Refresh token đang giữ |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "access_token": "...",
  "refresh_token": "...",
  "expires_in": 3600
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Refresh token hết hạn hoặc đã bị thu hồi | 401 | "Phiên đã hết hạn, vui lòng đăng nhập lại." |

## 6. Ghi chú thêm

```
Không có.
```

---

# 04. LOGOUT

## 1. Thông tin định danh API

- **Mã API đề xuất**: `LOGOUT`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/auth/logout`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Đăng xuất: thu hồi refresh_token của phiên hiện tại.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| refresh_token | string | Có |  | Refresh token cần thu hồi |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "logged_out": true
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
Không có.
```

---

# 05. GET_SERVER_TIME

## 1. Thông tin định danh API

- **Mã API đề xuất**: `GET_SERVER_TIME`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/time`
- **Mức xác thực cần dùng**:
  - [x] Chỉ chữ ký ứng dụng (**App Sign**)
  - [ ] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Trả giờ server. Mọi bộ đếm của game (khiên tân thủ 24 giờ, thời gian xây, luyện binh, hành quân, đợt bot công thành) tính theo giờ này thay vì đồng hồ máy người chơi, để không gian lận bằng cách chỉnh giờ.
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "now": 1798088400000
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
`now` là mili giây Unix.
```

---

# 06. GET_CITY

## 1. Thông tin định danh API

- **Mã API đề xuất**: `GET_CITY`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/city`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Tải thành của người chơi đang đăng nhập khi mở game. Mỗi tài khoản có đúng một thành.
Người chơi mới chưa có thành: trả `city: null`, game sẽ tự dựng thành khởi đầu rồi gọi PUT_CITY.
Trước khi trả, server ghi đè các trường do server giữ vào `state`: `kimNgan` (số dư ví), `colours` và `identityLocked` (cờ hiệu), `shieldUntil` (khiên tính từ lúc tạo thành theo giờ server).
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "city": {
    "version": 3,
    "revision": 42,
    "updated_at": 1798088400000,
    "state": { "version": 3, "cityName": "Thành mới", "treasury": 150, "...": "toàn bộ GameState, xem src/game/state.ts của repo FE" }
  }
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
`state` là một khối JSON (JSONB), server không cần hiểu hết nội dung ở bản đầu. Cấu trúc đầy đủ: `src/game/state.ts` trong repo Citadel_Assault_Army_Commander_FE.
```

---

# 07. PUT_CITY

## 1. Thông tin định danh API

- **Mã API đề xuất**: `PUT_CITY`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[x] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/city`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Lưu thành của người chơi. Game gọi sau mỗi thay đổi (xây, luyện, thu thuế, xong trận) và khi ứng dụng bị đưa xuống nền.
Lần gọi đầu tiên của một tài khoản là lúc tạo thành: server ghi nhận thời điểm tạo và đặt khiên tân thủ 24 giờ theo giờ server.
Server KHÔNG tin các trường sau trong `state` và luôn giữ giá trị của chính nó: `kimNgan`, `grants`, `colours`, `identityLocked`, `shieldUntil`, `createdAt`.
Dùng `revision` để tránh hai thiết bị ghi đè nhau: chỉ nhận khi `base_revision` bằng revision đang lưu, rồi tăng revision lên 1.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| state | object | Có | JSON, tối đa 256 KB; `state.version` phải bằng 3 | Toàn bộ GameState |
| base_revision | number | Có | Số nguyên >= 0; 0 khi tạo thành lần đầu | Revision mà bản lưu này dựa trên |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "revision": 43,
  "updated_at": 1798088460000
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| `base_revision` khác revision đang lưu (thiết bị khác đã lưu trước) | 409 | "Thành đã được cập nhật ở thiết bị khác. Vui lòng tải lại." |
| `state.version` không được hỗ trợ | 422 | "Phiên bản game quá cũ, vui lòng cập nhật." |
| `state` vượt 256 KB | 413 | "Dữ liệu thành quá lớn." |

## 6. Ghi chú thêm

```
Bản đầu lưu nguyên khối. Bước sau sẽ thay dần bằng các lệnh nhỏ (xây, luyện, xuất quân) để server tự áp luật chơi; toàn bộ luật nằm trong `src/game/` của repo FE dưới dạng hàm thuần.
```

---

# 08. SET_IDENTITY

## 1. Thông tin định danh API

- **Mã API đề xuất**: `SET_IDENTITY`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/city/identity`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Chọn cờ hiệu của thành: hình trên cờ, màu cờ, màu quân phục. Bắt buộc ngay sau lần đăng nhập đầu tiên.
Lần chọn đầu miễn phí và khoá luôn. Những lần sau chỉ được đổi khi người chơi có vật phẩm `identity_token` (Lệnh đổi kỳ hiệu): server trừ 1 vật phẩm rồi mới đổi.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| emblem | string | Có | Một trong: sun, moon, star, sword, lotus, mountain, wave, drum | Hình trên cờ |
| flag | string | Có | Một trong: crimson, amber, jade, azure, violet, moss, rose, ivory | Màu cờ |
| uniform | string | Có | Cùng danh sách màu với `flag` | Màu quân phục |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "colours": { "emblem": "lotus", "flag": "azure", "uniform": "jade" },
  "identity_locked": true,
  "identity_tokens_left": 0
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Đã chọn cờ hiệu và không có Lệnh đổi kỳ hiệu | 409 | "Cờ hiệu đã định. Cần 1 Lệnh đổi kỳ hiệu để đổi." |
| Giá trị giống hệt cờ hiệu hiện tại | 422 | "Chưa thay đổi gì." |

## 6. Ghi chú thêm

```
Danh sách hình và màu lấy từ `src/data/emblems.json` và `src/data/colours.json` của repo FE; nên để dạng dữ liệu cấu hình để thêm được sau này.
```

---

# 09. GET_CAMPS

## 1. Thông tin định danh API

- **Mã API đề xuất**: `GET_CAMPS`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/camps`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Danh sách trại bot mà người chơi có thể mang quân đi đánh (bảng Xuất chinh). Bản đầu mọi người chơi thấy cùng một danh sách; dữ liệu do admin sửa được, không hard-code.
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "camps": [
    {
      "id": "doi_sim",
      "name": "Trại cướp Đồi Sim",
      "level": 1,
      "marchSec": 30,
      "army": { "militia": 2 },
      "gateHp": 200,
      "cover": 0.6,
      "loot": { "gold": [70, 130], "resources": { "food": 40 }, "items": { "hide": 1 } },
      "respawnMin": 10
    }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
Dữ liệu seed: `src/api/mock/camps.json` của repo FE (6 trại, cấp 1-3). Giữ nguyên tên trường như mẫu vì game đọc thẳng.
```

---

# 10. GET_WALLET

## 1. Thông tin định danh API

- **Mã API đề xuất**: `GET_WALLET`
- **HTTP Method**: [x] GET &nbsp;&nbsp;[ ] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/wallet`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Số dư Kim ngân và các khoản cấp chưa nhận. Kim ngân là tiền cao cấp: người chơi KHÔNG tự kiếm được trong game, chỉ có từ nạp, sự kiện hoặc quà của admin.
Game gọi khi mở và khi mở cửa hàng.
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "kim_ngan": 30,
  "pending_grants": [
    { "id": "uuid", "kim_ngan": 100, "reason": "Quà admin", "source": "admin", "created_at": 1798088400000 }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

Không có lỗi riêng.

## 6. Ghi chú thêm

```
`source` là một trong: topup, event, admin.
```

---

# 11. CLAIM_GRANT

## 1. Thông tin định danh API

- **Mã API đề xuất**: `CLAIM_GRANT`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/wallet/grants/claim`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Nhận một khoản cấp Kim ngân đang chờ: cộng vào số dư và đánh dấu đã nhận. Mỗi khoản chỉ nhận được một lần, kể cả khi game gọi lặp lại (idempotent).
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| grant_id | string | Có | UUID của khoản cấp thuộc về user đang gọi | Khoản cấp cần nhận |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "kim_ngan": 130,
  "claimed": { "id": "uuid", "kim_ngan": 100, "reason": "Quà admin" }
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Khoản cấp không tồn tại hoặc không thuộc user này | 404 | "Không tìm thấy khoản cấp." |
| Khoản cấp đã được nhận | 409 | "Khoản này đã được nhận rồi." |

## 6. Ghi chú thêm

```
Không có.
```

---

# 12. BUY_PREMIUM_ITEM

## 1. Thông tin định danh API

- **Mã API đề xuất**: `BUY_PREMIUM_ITEM`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/shop/premium/buy`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Mua vật phẩm bằng Kim ngân. Bản đầu chỉ có `identity_token` (Lệnh đổi kỳ hiệu, giá 50 Kim ngân). Server trừ Kim ngân và cộng vật phẩm vào kho vật phẩm cao cấp của user trong cùng một transaction.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| item | string | Có | Mã vật phẩm đang bán, VD: identity_token | Vật phẩm muốn mua |
| quantity | number | Không | Số nguyên 1-10, mặc định 1 | Số lượng |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "kim_ngan": 80,
  "item": "identity_token",
  "owned": 1
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Không đủ Kim ngân | 402 | "Không đủ Kim ngân." |
| Vật phẩm không bán | 404 | "Không bán vật phẩm này." |

## 6. Ghi chú thêm

```
Bảng giá lấy từ `src/data/premium_shop.json` của repo FE; nên để admin sửa được.
```

---

# 13. SUBMIT_BATTLE

## 1. Thông tin định danh API

- **Mã API đề xuất**: `SUBMIT_BATTLE`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/battles`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Gửi kết quả một trận vừa đánh xong (bot công thành, hoặc người chơi công trại bot) để server ghi nhận và kiểm tra.
Trận được tính bằng mô phỏng tất định: cùng `input` thì cùng kết quả trên mọi máy. Bản đầu server chỉ lưu lại và trả `accepted: true`. Bước sau server tự chạy lại mô phỏng từ `input` và so `winner`, `ticks`; sai thì trả `accepted: false`.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| kind | string | Có | raid hoặc assault | raid: bot công thành người chơi; assault: người chơi công trại bot |
| input | object | Có | JSON, tối đa 16 KB | BattleInput: seed, defenders, attackers, gateHp, cover, ram, ladders, exposedCivilians |
| winner | string | Có | defender hoặc attacker | Bên thắng theo máy người chơi |
| ticks | number | Có | Số nguyên 1-240 | Số nhịp trận kéo dài |
| camp_id | string | Không | Bắt buộc khi kind = assault | Trại bị đánh |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "accepted": true,
  "battle_id": "uuid"
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Thiếu `camp_id` khi kind = assault, hoặc trại không tồn tại | 422 | "Thiếu thông tin trại bị đánh." |

## 6. Ghi chú thêm

```
Cấu trúc `input` và thuật toán: `src/sim/battle.ts` của repo FE. Giới hạn tần suất đề xuất: 30 trận mỗi giờ cho một user.
```

---

# 14. ADMIN_GRANT_KIM_NGAN

## 1. Thông tin định danh API

- **Mã API đề xuất**: `ADMIN_GRANT_KIM_NGAN`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất** (phần sau `/api/v1/gamecongthanh`): `/admin/wallet/grant`
- **Mức xác thực cần dùng**:
  - [ ] Chỉ chữ ký ứng dụng (**App Sign**)
  - [x] Chữ ký ứng dụng **+** Đăng nhập người dùng (**App Sign + User JWT**)

## 2. Mô tả nghiệp vụ

```
Cấp Kim ngân cho một người chơi (quà admin, thưởng sự kiện, ghi nhận nạp). Tạo một khoản cấp ở trạng thái chờ; người chơi nhận qua CLAIM_GRANT.
API này KHÔNG gọi từ game: chỉ chạy trong CMS của dev1002-api-center, bởi tài khoản admin api-center hoặc tài khoản được cấp quyền quản lý gamecongthanh.
```

## 3. Tham số Đầu vào (Request Body)

| Tên trường | Kiểu dữ liệu | Bắt buộc? | Ràng buộc | Mô tả |
|---|---|---|---|---|
| user_id | string | Có | UUID người chơi của app gamecongthanh | Người nhận |
| kim_ngan | number | Có | Số nguyên 1-100000 | Số Kim ngân cấp |
| reason | string | Có | 1-120 ký tự | Lý do, hiện cho người chơi |
| source | string | Có | topup, event hoặc admin | Nguồn của khoản cấp |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "grant": { "id": "uuid", "user_id": "uuid", "kim_ngan": 100, "reason": "Quà admin", "source": "admin", "created_at": 1798088400000 }
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Tình huống lỗi | HTTP Status đề xuất | Thông báo hiển thị |
|---|---|---|
| Không tìm thấy người chơi | 404 | "Không tìm thấy người chơi." |

## 6. Ghi chú thêm

```
Cần thêm trang quản lý trong CMS (tương tự ManageMotobrawl): tìm người chơi, xem số dư và lịch sử khoản cấp, cấp Kim ngân.
```

---
_Gửi file này cho đội ngũ dev1002-api-center để được triển khai._
