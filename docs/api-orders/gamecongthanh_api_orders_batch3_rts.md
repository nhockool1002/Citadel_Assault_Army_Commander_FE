# Order Format — Yêu Cầu Phát Triển API Mới (đợt 3: chiến thuật thời gian thực)

| Thông tin | Giá trị |
|---|---|
| Ứng dụng | Citadel Assault Army Commander (`gamecongthanh`) |
| Base URL | `https://dev100-api-center.nhutnm.id.vn/api/v1/gamecongthanh` |
| Người yêu cầu | Nhut (nhockool1002) |
| Ngày yêu cầu | 24/12/2026 |

## Bối cảnh: game đổi lối chơi hoàn toàn

Game chuyển từ "xây thành lâu dài" sang **đánh từng trận kiểu chiến thuật thời gian thực trên PC**: mỗi trận các phe bắt đầu với tài nguyên như nhau, xây căn cứ, khai thác, điều quân, diệt hết công trình đối phương. Có chơi một mình (không cần backend) và chơi qua mạng (cần đợt này).

Hệ quả với backend:

- **Giữ nguyên**: toàn bộ API tài khoản (`/auth/*`), `/time`, `GET_WALLET` và Kim ngân, `SET_IDENTITY` (cờ và màu quân vẫn dùng làm màu phe).
- **Ngừng dùng, không cần phát triển tiếp**: `/city`, `/camps`, `/battles`, và toàn bộ **đợt 2** (`/world/*`, `/ranking` cũ, mục A–E). Chưa cần xoá; frontend bản mới không gọi nữa. Gói `battlesim` (Go) cũng không còn dùng.
- **Làm mới**: 8 API REST và 1 kết nối WebSocket dưới đây, cùng phần hạ tầng ở mục "Hạ tầng".

## Cách chơi mạng hoạt động (đọc trước)

Frontend dùng mô hình **đồng bộ lệnh**: mọi máy chạy cùng một mô phỏng tất định, chỉ gửi **lệnh** của người chơi (đi tới đâu, xây gì). Server **không mô phỏng trận**, chỉ làm 5 việc:

1. Giữ phòng chờ và danh sách người trong phòng.
2. Trong trận: cứ **100 ms** gom lệnh nhận được của mọi người thành một **lượt** (turn) đánh số tăng dần và phát cho cả phòng. Máy khách chỉ mô phỏng tới lượt đã nhận, nên server là đồng hồ chung.
3. So mã kiểm (hash) trạng thái các máy gửi lên định kỳ; lệch nhau là trận bị đánh dấu `desync`.
4. Lưu nhật ký các lượt làm bản xem lại.
5. Nhận kết quả, cập nhật thống kê và điểm xếp hạng.

Vì chỉ chuyển tiếp nên tải rất nhẹ: một trận 13 người khoảng 10 gói nhỏ mỗi giây mỗi người.

| # | Mã API | Method | Đường dẫn | Xác thực |
|---|---|---|---|---|
| 01 | `RTS_WS_TICKET` | POST | `/rts/ticket` | App Sign + User JWT |
| 02 | `RTS_LIST_ROOMS` | GET | `/rts/rooms` | App Sign + User JWT |
| 03 | `RTS_CREATE_ROOM` | POST | `/rts/rooms` | App Sign + User JWT |
| 04 | `RTS_MATCH_HISTORY` | GET | `/rts/matches` | App Sign + User JWT |
| 05 | `RTS_GET_MATCH` | GET | `/rts/match` | App Sign + User JWT |
| 06 | `RTS_GET_REPLAY` | GET | `/rts/replay` | App Sign + User JWT |
| 07 | `RTS_RANKING` | GET | `/rts/ranking` | App Sign + User JWT |
| 08 | `RTS_PROFILE` | GET | `/rts/profile` | App Sign + User JWT |
| 09 | `RTS_SOCKET` | WebSocket | `/rts/ws` | Vé một lần từ API 01 |

Mọi API REST đi qua cổng ký của frontend như cũ (`/api/gc?path=/rts/...`), nên tham số định danh để ở **query string**, không để trong đường dẫn. Mọi mốc thời gian là mili giây Unix. Tên trường giữ đúng như mẫu vì game đọc thẳng.

---

# 01. RTS_WS_TICKET

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_WS_TICKET`
- **HTTP Method**: [ ] GET &nbsp;&nbsp;[x] POST &nbsp;&nbsp;[ ] PUT &nbsp;&nbsp;[ ] DELETE &nbsp;&nbsp;[ ] PATCH
- **Đường dẫn đề xuất**: `/rts/ticket`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Trình duyệt không gắn được header vào kết nối WebSocket, và app_secret không được nằm trong trình duyệt, nên WebSocket không dùng App Sign.
API này đổi phiên đăng nhập lấy một VÉ dùng một lần: chuỗi ngẫu nhiên >= 32 byte, sống 30 giây, gắn với user_id. Máy khách mở wss://.../rts/ws?ticket=<vé>. Server kiểm vé, xoá vé ngay khi dùng, và coi kết nối đó là của user_id ấy tới khi đóng.
Mỗi tài khoản chỉ có 1 kết nối sống: kết nối mới thay kết nối cũ (kết nối cũ nhận {"t":"kicked","reason":"replaced"} rồi bị đóng).
```

## 3. Tham số Đầu vào (Request Body)

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{ "ticket": "b64url...", "wsUrl": "wss://dev100-api-center.nhutnm.id.vn/api/v1/gamecongthanh/rts/ws", "expiresIn": 30 }
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng (nếu có)

| Mã lỗi | Khi nào |
|---|---|
| `RTS_BANNED` | Tài khoản bị khoá chơi mạng |

## 6. Ghi chú thêm

```
wsUrl do server trả để sau này đổi máy chủ trận không phải sửa frontend.
```

---

# 02. RTS_LIST_ROOMS

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_LIST_ROOMS`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/rooms`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Danh sách phòng đang chờ (status = "lobby") và đang đánh (status = "playing"), mới nhất trước, tối đa 50. Phòng đang đánh chỉ để hiển thị, không vào được.
Phòng nằm trong bộ nhớ của tiến trình là đủ (mất khi khởi động lại server là chấp nhận được).
```

## 3. Tham số Đầu vào

Không có tham số.

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "rooms": [
    { "id": "r_8fk2", "name": "Phòng của Kang", "host": "Kang", "map": "song_hong", "mode": "ffa", "ranked": true,
      "humans": 2, "bots": 3, "maxSlots": 8, "hasPassword": false, "status": "lobby", "simVersion": "rts-1", "createdAt": 1798100000000 }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

Không có lỗi riêng.

## 6. Ghi chú thêm

```
mode: "ffa" (mỗi người một phe), "teams" (chia đội), "coop" (người cùng đánh bot).
```

---

# 03. RTS_CREATE_ROOM

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_CREATE_ROOM`
- **HTTP Method**: [x] POST
- **Đường dẫn đề xuất**: `/rts/rooms`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Tạo phòng và trả về id. Người tạo là chủ phòng; họ vào phòng bằng thông điệp "join" trên WebSocket như mọi người khác (ô số 0 để dành cho chủ phòng trong 60 giây; quá hạn không ai vào thì xoá phòng).
Phòng trống (không còn người) bị xoá ngay. Mỗi tài khoản chỉ làm chủ 1 phòng cùng lúc.
Server KHÔNG cần hiểu bản đồ: map, simVersion, settings là dữ liệu của frontend, server giữ nguyên và phát lại.
```

## 3. Tham số Đầu vào (Request Body)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `name` | string | có | 3–40 ký tự |
| `map` | string | có | mã bản đồ, tối đa 40 ký tự |
| `maxSlots` | number | có | 2–13 |
| `mode` | string | có | `ffa` \| `teams` \| `coop` |
| `ranked` | boolean | có | chỉ có hiệu lực khi kết thúc trận thoả điều kiện ở API 09 |
| `password` | string | không | tối đa 32 ký tự; lưu dạng băm |
| `simVersion` | string | có | phiên bản mô phỏng của máy khách; ai khác phiên bản không vào được |
| `settings` | object | có | tối đa 2 KB, server không đọc (vàng khởi đầu, sương mù, tốc độ...) |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{ "id": "r_8fk2" }
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

| Mã lỗi | Khi nào |
|---|---|
| `RTS_ROOM_LIMIT` | Tài khoản đang làm chủ một phòng khác, hoặc server đã đủ số phòng tối đa |
| `RTS_ROOM_INVALID` | Tham số sai khoảng cho phép |

## 6. Ghi chú thêm

```
Đề xuất giới hạn ban đầu: 200 phòng toàn server.
```

---

# 04. RTS_MATCH_HISTORY

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_MATCH_HISTORY`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/matches`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Các trận mạng gần đây của một người chơi (mặc định là người gọi), mới nhất trước.
```

## 3. Tham số Đầu vào (Query)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `player` | string | không | user_id; bỏ trống = người gọi |
| `limit` | number | không | 1–50, mặc định 20 |
| `before` | number | không | chỉ lấy trận kết thúc trước mốc này (phân trang) |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "matches": [
    { "id": "m_19c", "map": "song_hong", "mode": "teams", "ranked": true, "status": "finished", "endedAt": 1798100900000, "durationSec": 1260,
      "players": 6, "myTeam": 1, "winnerTeam": 1, "result": "win", "ratingChange": 18, "hasReplay": true }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

Không có lỗi riêng.

## 6. Ghi chú thêm

```
status: "finished" | "desync" | "aborted". result: "win" | "loss" | "draw" | "none" (trận desync/aborted).
```

---

# 05. RTS_GET_MATCH

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_GET_MATCH`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/match`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Bảng tổng kết một trận: từng người/bot với phe, màu, kết quả và thông số. Ai đã đăng nhập cũng xem được.
```

## 3. Tham số Đầu vào (Query)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `id` | string | có | mã trận |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "id": "m_19c", "map": "song_hong", "mode": "teams", "ranked": true, "status": "finished", "simVersion": "rts-1",
  "startedAt": 1798099640000, "endedAt": 1798100900000, "durationSec": 1260, "winnerTeam": 1,
  "slots": [
    { "slot": 0, "kind": "human", "playerId": "uuid", "name": "Kang", "team": 1, "colour": "crimson", "emblem": "sun", "outcome": "win",
      "ratingBefore": 1200, "ratingAfter": 1218,
      "stats": { "unitsBuilt": 84, "unitsLost": 51, "unitsKilled": 97, "buildingsBuilt": 14, "buildingsLost": 3, "buildingsDestroyed": 11, "goldGathered": 18400, "woodGathered": 9200, "score": 5120 } },
    { "slot": 1, "kind": "bot", "playerId": null, "name": "Bot Khó", "team": 2, "colour": "azure", "emblem": "moon", "outcome": "loss", "ratingBefore": null, "ratingAfter": null, "stats": { } }
  ]
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

| Mã lỗi | Khi nào |
|---|---|
| `RTS_MATCH_NOT_FOUND` | Không có trận này |

## 6. Ghi chú thêm

```
"stats" do máy khách gửi lên trong thông điệp "result" (API 09); server lưu nguyên, không tính.
```

---

# 06. RTS_GET_REPLAY

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_GET_REPLAY`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/replay`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Bản xem lại: dữ liệu khởi tạo trận và toàn bộ các lượt server đã phát, đúng thứ tự. Máy khách chạy lại mô phỏng từ đó.
```

## 3. Tham số Đầu vào (Query)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `id` | string | có | mã trận |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "id": "m_19c", "simVersion": "rts-1",
  "start": { "map": "song_hong", "seed": 918273645, "settings": { }, "slots": [ { "slot": 0, "kind": "human", "name": "Kang", "team": 1, "colour": "crimson", "emblem": "sun", "difficulty": null } ] },
  "turns": [ [12, [[0, "…lệnh…"], [3, "…lệnh…"]]], [13, [[0, "…"]]] ],
  "lastTurn": 12600
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

| Mã lỗi | Khi nào |
|---|---|
| `RTS_MATCH_NOT_FOUND` | Không có trận này |
| `RTS_REPLAY_GONE` | Bản xem lại đã bị dọn (quá hạn lưu) |

## 6. Ghi chú thêm

```
"turns" chỉ chứa các lượt CÓ lệnh: mỗi phần tử là [số lượt, [[ô, chuỗi lệnh], ...]]. "start" là đúng nội dung thông điệp "start" của API 09.
Lưu nén (gzip) trong DB hoặc file; một trận 30 phút khoảng 100–300 KB trước nén. Đề xuất giữ 30 ngày, hoặc 200 trận gần nhất mỗi người.
Cho phép trả kèm Content-Encoding: gzip.
```

---

# 07. RTS_RANKING

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_RANKING`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/ranking`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Bảng xếp hạng theo điểm (rating) của một hàng đấu, cao trước; kèm vị trí của người gọi dù họ ngoài top.
Có 2 hàng đấu, điểm tách riêng: "duel" (trận xếp hạng đúng 2 người) và "team" (trận xếp hạng từ 3 người trở lên, gồm cả ffa).
Chỉ hiện người đã đánh >= 5 trận xếp hạng ở hàng đó.
```

## 3. Tham số Đầu vào (Query)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `queue` | string | có | `duel` \| `team` |
| `limit` | number | không | 1–100, mặc định 50 |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "queue": "duel",
  "top": [ { "rank": 1, "playerId": "uuid", "name": "Kang", "rating": 1482, "wins": 31, "losses": 12, "colours": { "emblem": "sun", "flag": "crimson", "uniform": "azure" } } ],
  "me": { "rank": 57, "rating": 1204, "wins": 6, "losses": 5, "placed": true }
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

Không có lỗi riêng.

## 6. Ghi chú thêm

```
"placed": false khi người gọi chưa đủ 5 trận (rank = null).
```

---

# 08. RTS_PROFILE

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_PROFILE`
- **HTTP Method**: [x] GET
- **Đường dẫn đề xuất**: `/rts/profile`
- **Mức xác thực cần dùng**: [x] **App Sign + User JWT**

## 2. Mô tả nghiệp vụ

```
Thống kê cộng dồn của một người chơi qua mọi trận mạng đã kết thúc (kể cả trận không xếp hạng và trận đánh bot).
Server cộng dồn từ "stats" của từng trận khi trận kết thúc bình thường (status = "finished").
```

## 3. Tham số Đầu vào (Query)

| Trường | Kiểu | Bắt buộc | Mô tả |
|---|---|---|---|
| `player` | string | không | user_id; bỏ trống = người gọi |

## 4. Dữ liệu Trả về khi Thành công (Response)

```json
{
  "playerId": "uuid", "name": "Kang", "colours": { "emblem": "sun", "flag": "crimson", "uniform": "azure" },
  "ratings": { "duel": { "rating": 1204, "wins": 6, "losses": 5, "rank": 57 }, "team": { "rating": 1200, "wins": 0, "losses": 0, "rank": null } },
  "totals": { "matches": 41, "wins": 22, "losses": 17, "draws": 2, "playSec": 51200, "unitsBuilt": 3100, "unitsLost": 2400, "unitsKilled": 3350, "buildingsDestroyed": 402, "goldGathered": 612000, "woodGathered": 300500 },
  "byMode": { "ffa": { "matches": 10, "wins": 4 }, "teams": { "matches": 19, "wins": 11 }, "coop": { "matches": 12, "wins": 7 } },
  "favouriteMap": "song_hong", "longestWinStreak": 5, "currentWinStreak": 2
}
```

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

| Mã lỗi | Khi nào |
|---|---|
| `RTS_PLAYER_NOT_FOUND` | Không có người chơi này |

## 6. Ghi chú thêm

```
Các khoá trong "totals" trùng tên với "stats" của trận để server cộng thẳng, không cần hiểu nghĩa.
```

---

# 09. RTS_SOCKET (WebSocket)

## 1. Thông tin định danh API

- **Mã API đề xuất**: `RTS_SOCKET`
- **Giao thức**: WebSocket (`gofiber/websocket/v2`), **không** qua cổng ký của frontend: trình duyệt nối thẳng tới VPS
- **Đường dẫn đề xuất**: `/rts/ws?ticket=<vé từ API 01>`
- **Mức xác thực**: vé một lần. Không App Sign, không JWT trong query.

## 2. Mô tả nghiệp vụ

```
Một kết nối cho cả phòng chờ lẫn trận. Mọi thông điệp là JSON dạng văn bản, có trường "t" là loại.
Kiểm khi bắt tay: vé hợp lệ và chưa dùng; header Origin thuộc danh sách cho phép (như cổng ký: domain Vercel của game, localhost khi dev). Sai thì trả 401/403, không nâng cấp kết nối.
Server gửi ping mỗi 15 giây; 45 giây không thấy pong hoặc dữ liệu thì coi là rớt.
```

### 2.1 Phòng chờ

Máy khách gửi:

| `t` | Trường | Ý nghĩa |
|---|---|---|
| `join` | `room`, `password?`, `simVersion` | Vào phòng, nhận ô trống đầu tiên |
| `leave` | | Rời phòng |
| `slot` | `slot`, `team?`, `colour?`, `emblem?` | Đổi phe/màu/huy hiệu của chính mình; chủ phòng đổi được ô bot |
| `ready` | `ready` (bool) | Sẵn sàng |
| `host` | `op`, ... | Chỉ chủ phòng. `op`: `addBot` (`slot`, `difficulty`, `team`), `closeSlot`/`openSlot` (`slot`), `kick` (`slot`), `config` (`map?`, `mode?`, `ranked?`, `settings?`, `name?`), `start` |
| `chat` | `text` (tối đa 200 ký tự), `scope` (`all`\|`team`) | Trò chuyện, cả trong phòng lẫn trong trận |

Server gửi:

| `t` | Trường | Ý nghĩa |
|---|---|---|
| `room` | toàn bộ trạng thái phòng | Gửi cho cả phòng sau MỖI thay đổi (đơn giản hơn gửi từng phần) |
| `chat` | `slot`, `name`, `text`, `scope` | |
| `error` | `code`, `message` | `RTS_ROOM_NOT_FOUND`, `RTS_ROOM_FULL`, `RTS_ROOM_PASSWORD`, `RTS_ROOM_VERSION`, `RTS_ROOM_PLAYING`, `RTS_NOT_HOST`, `RTS_NOT_READY`, `RTS_RATE_LIMIT` |
| `kicked` | `reason` | Bị chủ phòng mời ra, hoặc đăng nhập ở nơi khác |

Trạng thái phòng (thông điệp `room`):

```json
{ "t": "room", "id": "r_8fk2", "name": "Phòng của Kang", "hostSlot": 0, "map": "song_hong", "mode": "teams", "ranked": true, "simVersion": "rts-1", "settings": { }, "status": "lobby",
  "slots": [
    { "slot": 0, "kind": "human", "playerId": "uuid", "name": "Kang", "team": 1, "colour": "crimson", "emblem": "sun", "ready": true, "difficulty": null, "connected": true },
    { "slot": 1, "kind": "bot", "playerId": null, "name": "Bot Khó", "team": 2, "colour": "azure", "emblem": "moon", "ready": true, "difficulty": "hard", "connected": true },
    { "slot": 2, "kind": "open" }, { "slot": 3, "kind": "closed" }
  ] }
```

Quy tắc: `name` của người lấy từ display_name; `colour` không trùng nhau trong phòng (server từ chối đổi sang màu đã có người dùng); khi vào phòng, màu và huy hiệu mặc định lấy từ `SET_IDENTITY` nếu chưa ai dùng. Chủ phòng rời thì người vào sớm nhất còn lại làm chủ. `start` chỉ được khi mọi người đã `ready` và có ít nhất 2 phe khác nhau.

### 2.2 Bắt đầu trận

Khi chủ phòng `start`, server tạo bản ghi trận, sinh `seed` (số nguyên 32 bit ngẫu nhiên) và gửi cho cả phòng:

```json
{ "t": "start", "match": "m_19c", "seed": 918273645, "map": "song_hong", "settings": { }, "simVersion": "rts-1", "turnMs": 100, "mySlot": 0,
  "slots": [ { "slot": 0, "kind": "human", "name": "Kang", "team": 1, "colour": "crimson", "emblem": "sun", "difficulty": null } ] }
```

Mỗi máy trả `{"t":"loaded"}` khi nạp xong bản đồ. Khi mọi người đã `loaded` (hoặc sau 30 giây: ai chưa xong bị coi là rớt), server gửi `{"t":"go"}` và bắt đầu phát lượt.

### 2.3 Trong trận

- Máy khách gửi lệnh: `{"t":"cmd","c":"<chuỗi lệnh>"}`. Server **không đọc** nội dung `c` (tối đa 2 KB), chỉ gắn số ô của người gửi.
- Cứ `turnMs` (100 ms) server phát cho cả phòng: `{"t":"turn","n":1234,"c":[[0,"…"],[3,"…"]]}`. `n` tăng 1 mỗi lần, bắt đầu từ 1. `c` gom mọi lệnh nhận được từ lượt trước theo đúng thứ tự nhận; không có lệnh thì bỏ trường `c` (vẫn phải gửi lượt rỗng: đó là nhịp đồng hồ). **Thứ tự và nội dung phải giống hệt nhau cho mọi máy.**
- Máy khách gửi mã kiểm mỗi 50 lượt: `{"t":"hash","n":1250,"h":"9f3a1c20"}`. Server so các mã cùng `n`: có máy lệch thì đánh dấu trận `desync`, gửi `{"t":"desync","n":1250}` cho cả phòng, trận vẫn chơi tiếp nhưng không tính xếp hạng.
- Rớt mạng: server chèn vào lượt kế tiếp `{"t":"turn","n":…,"drop":[3]}` (ô 3 rớt). Người rớt có **60 giây** để nối lại (`join` lại đúng phòng bằng vé mới); server gửi họ `start` kèm `"resume": true` rồi toàn bộ các lượt đã phát (thông điệp `{"t":"turns","from":1,"list":[…]}` chia gói ≤ 256 KB), sau đó các lượt mới. Nối lại thành công thì lượt kế tiếp có `"back":[3]`. Quá 60 giây thì lượt kế tiếp có `"gone":[3]`: frontend cho bot đánh thay phe đó.
- Bỏ cuộc: `{"t":"surrender"}` → lượt kế tiếp có `"gone":[ô]`.
- Tạm dừng: không hỗ trợ ở đợt này.

### 2.4 Kết thúc trận

Mỗi máy khi mô phỏng xác định xong kết quả gửi:

```json
{ "t": "result", "n": 12600, "winnerTeam": 1, "outcomes": { "0": "win", "1": "loss", "2": "win" }, "stats": { "0": { "unitsBuilt": 84, "unitsLost": 51, "unitsKilled": 97, "buildingsBuilt": 14, "buildingsLost": 3, "buildingsDestroyed": 11, "goldGathered": 18400, "woodGathered": 9200, "score": 5120 } } }
```

Server chốt khi **quá nửa** số người còn kết nối gửi kết quả giống nhau (`winnerTeam` và `outcomes`), hoặc chỉ còn 1 người kết nối và họ gửi kết quả. Sau đó: lưu trận (`finished`), lưu bản xem lại, cộng thống kê, tính điểm, rồi gửi cho cả phòng `{"t":"over","match":"m_19c","winnerTeam":1,"ratings":{"0":{"before":1200,"after":1218}}}` và đưa phòng về `lobby`.

Trận kết thúc bất thường: không còn ai kết nối trước khi có kết quả → `aborted`; các kết quả không khớp nhau → `desync`. Hai loại này không cộng điểm, không cộng thống kê, vẫn lưu bản xem lại.

### 2.5 Điểm xếp hạng

Trận được tính điểm khi đủ cả: phòng đặt `ranked: true`; `mode` là `ffa` hoặc `teams`; có ít nhất 2 phe mà mỗi phe có ít nhất 1 người thật; `status = finished`; thời lượng ≥ 120 giây.

- Điểm khởi đầu 1200, Elo với K = 32 (K = 40 trong 10 trận đầu của mỗi người ở hàng đó).
- Hàng `duel` khi trận có đúng 2 người thật và không bot; còn lại vào hàng `team`.
- Trận nhiều phe: điểm của một phe = trung bình điểm các người thật trong phe; phe thắng đấu Elo lần lượt với từng phe thua rồi lấy trung bình mức thay đổi; mọi người trong cùng phe nhận cùng mức thay đổi. Hoà (`winnerTeam = 0`) tính 0.5.
- Bỏ cuộc hoặc rớt quá 60 giây tính là thua nếu phe đó thua.

## 5. Các Trường hợp Lỗi Nghiệp vụ Riêng

Đã liệt kê trong bảng `error` ở mục 2.1.

## 6. Ghi chú thêm

```
Giới hạn tốc độ mỗi kết nối: 30 thông điệp "cmd" mỗi giây, 5 "chat" mỗi 10 giây; vượt thì bỏ thông điệp và trả error RTS_RATE_LIMIT, vượt liên tục 5 giây thì đóng kết nối. Kích thước thông điệp tối đa 4 KB.
Bot không phải kết nối nào cả: mọi máy khách tự chạy bot giống hệt nhau trong mô phỏng. Server chỉ lưu ô đó là "bot".
Vòng phát lượt nên là 1 goroutine + ticker cho mỗi trận; ghi nhật ký lượt vào bộ nhớ, ghi DB một lần khi trận kết thúc.
```

---

# Hạ tầng

1. **Reverse proxy (aaPanel/nginx)**: bật nâng cấp WebSocket cho `/api/v1/gamecongthanh/rts/ws` (`proxy_http_version 1.1`, header `Upgrade` và `Connection "upgrade"`), `proxy_read_timeout` ≥ 75s, tắt buffering cho đường dẫn này. Phải chạy **wss** (chứng chỉ TLS hiện có).
2. **Middleware**: route WebSocket nằm ngoài middleware App Sign và ngoài rate limit theo request của REST; có kiểm Origin riêng.
3. **Triển khai**: push `main` đang tự deploy và khởi động lại tiến trình sẽ **cắt mọi trận đang đánh**. Đề xuất: trước khi dừng, gửi `{"t":"error","code":"RTS_SERVER_RESTART"}` cho mọi kết nối và đánh dấu các trận dở là `aborted`; về sau cân nhắc tách dịch vụ trận thành container riêng để deploy API không ảnh hưởng.
4. **CSDL** (đề xuất): `rts_matches` (id, map, mode, ranked, status, sim_version, seed, settings jsonb, started_at, ended_at, winner_team), `rts_match_slots` (match_id, slot, kind, user_id, name, team, colour, emblem, difficulty, outcome, rating_before, rating_after, stats jsonb), `rts_ratings` (user_id, queue, rating, wins, losses, games), `rts_player_totals` (user_id, totals jsonb, by_mode jsonb, streaks), `rts_replays` (match_id, data bytea nén, created_at). Phòng chờ và vé: trong bộ nhớ.
5. **Giám sát**: log số phòng, số kết nối, số trận đang chạy; cảnh báo khi vòng phát lượt trễ quá 50 ms.

# Thứ tự ưu tiên

1. Hạ tầng WebSocket + `RTS_WS_TICKET` + phần phòng chờ của `RTS_SOCKET` (mục 2.1) + `RTS_LIST_ROOMS`, `RTS_CREATE_ROOM`.
2. Phát lượt trong trận (2.2, 2.3 không gồm nối lại).
3. Kết thúc trận, `RTS_GET_MATCH`, `RTS_MATCH_HISTORY`, `RTS_GET_REPLAY`.
4. Điểm xếp hạng, `RTS_RANKING`, `RTS_PROFILE`.
5. Nối lại khi rớt mạng.

Frontend làm phần chơi một mình trước (không cần backend) và sẽ nối phần mạng theo đúng thứ tự trên; nếu backend muốn đổi tên trường hay thông điệp nào, báo lại trên thẻ để hai bên khớp trước khi code.
