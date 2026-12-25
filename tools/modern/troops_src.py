# The 300 national troop types: ten for each country. One row per troop:
#   slug | name | role | hat:colour | vest colour | weapon | extra
# The role fixes what the troop does in battle (see ROLES in src/modern/troops.ts); the rest is how it looks.
# Blank weapon or extra falls back to the role's usual kit. Run this file to write src/modern/troops.json.
import json, sys

PAL = {
    'wood': (86, 98, 66), 'olive': (96, 104, 70), 'jungle': (60, 84, 52), 'tiger': (92, 88, 56), 'fleck': (84, 92, 64), 'multi': (134, 128, 96),
    'desert': (176, 156, 112), 'sand': (196, 176, 130), 'khaki': (160, 144, 104), 'grey': (120, 124, 120), 'digi': (104, 116, 124), 'navy': (40, 52, 80),
    'black': (34, 36, 40), 'white': (226, 228, 224), 'blue': (44, 62, 110), 'sky': (110, 150, 190), 'green': (40, 96, 60), 'maroon': (128, 48, 84),
    'tan': (150, 124, 84), 'brown': (104, 78, 54), 'gold': (200, 170, 70), 'teal': (40, 110, 110), 'dark': (56, 58, 54), 'cream': (214, 206, 180),
}
ROLE_KIT = {   # role: (weapon, extra) when the row leaves them blank
    'line': ('rifle', None), 'marine': ('rifle', None), 'para': ('rifle', 'chute'), 'mountain': ('rifle', 'rope'), 'jungle': ('rifle', None), 'desert': ('rifle', None),
    'recon': ('rifle', 'radio'), 'sniper': ('sniper', 'ghillie'), 'sapper': ('satchel', None), 'frogman': ('smg', 'scuba'), 'commando': ('smg', 'nvg'),
    'guard': ('bayonet', None), 'ct': ('smg', 'shield'), 'militia': ('rifle', None), 'manpads': ('manpads', None), 'flame': ('flame', None), 'border': ('rifle', None),
    'at': ('rpg', 'rockets'), 'ranger': ('rifle', None), 'k9': ('smg', 'dog'), 'mg': ('mg', 'belt'),
}
T = {}
T['vn'] = '''hqdb|Hải quân đánh bộ|marine|helmet:navy|navy|ak|
dcn|Đặc công nước|frogman|mask:black|black|ak|scuba
bp|Bộ đội Biên phòng|border|cap:olive|olive|ak|
tsdn|Trinh sát đặc nhiệm|recon|boonie:jungle|jungle|ak|ghillie
cb|Công binh|sapper|pith:olive|olive|satchel|
igla|Phòng không vác vai Igla|manpads|pith:olive|olive|manpads|
hh|Bộ đội Hoá học|flame|helmet:olive|khaki|flame|gasmask
dqtv|Dân quân tự vệ|militia|cone:khaki|khaki|ak|
csdc|Cảnh sát cơ động|ct|balaclava:black|black|smg|shield
cv|Cảnh vệ|guard|peaked:olive|olive|bayonet|'''
T['us'] = '''usmc|Marines|marine|helmet:multi|multi|rifle|
82nd|82nd Airborne|para|beret:maroon|multi|rifle|chute
rangers|75th Rangers|ranger|helmet:multi|multi|rifle|nvg
greenberets|Green Berets|commando|beret:green|multi|rifle|radio
seals|Navy SEALs|frogman|mask:black|black|smg|scuba
10mtn|10th Mountain|mountain|helmet:white|white|rifle|rope
101st|101st Air Assault|para|helmet:multi|multi|mg|belt
raiders|Marine Raiders|commando|boonie:multi|multi|smg|nvg
sapper|Sapper|sapper|helmet:multi|multi|satchel|
guard|National Guard|militia|cap:multi|multi|rifle|'''
T['ru'] = '''vdv|VDV|para|beret:sky|fleck|ak|chute
morpekh|Hải quân đánh bộ|marine|beret:black|black|ak|
gru|Spetsnaz GRU|commando|balaclava:dark|fleck|ak|nvg
rosgv|Rosgvardiya|ct|beret:maroon|digi|ak|shield
gorny|Bộ binh sơn cước|mountain|ushanka:grey|white|ak|rope
razvedka|Trinh sát Razvedka|recon|boonie:fleck|fleck|ak|ghillie
shturm|Công binh xung kích|sapper|helmet:dark|dark|satchel|armour
vympel|Vympel|ct|helmet:black|black|smg|nvg
rpo|Lính phun lửa RPO|flame|helmet:fleck|fleck|rpo|rockets
snayper|Bắn tỉa|sniper|hood:fleck|fleck|sniper|ghillie'''
T['cn'] = '''plamc|Thuỷ quân lục chiến|marine|helmet:sky|sky|bullpup|
airborne|Quân đoàn dù|para|helmet:digi|digi|bullpup|chute
pap|Cảnh sát vũ trang|border|peaked:green|green|bullpup|
snowleopard|Tuyết Báo|ct|helmet:black|black|smg|shield
jiaolong|Giao Long|frogman|mask:black|navy|smg|scuba
tibet|Sơn cước Tây Tạng|mountain|ushanka:wood|white|bullpup|rope
zhencha|Trinh sát|recon|boonie:wood|wood|bullpup|ghillie
gongbing|Công binh|sapper|helmet:wood|wood|satchel|
qw2|Phòng không vác vai|manpads|helmet:wood|wood|manpads|
minbing|Dân binh|militia|cap:olive|olive|ak|'''
T['gb'] = '''rm|Royal Marines|marine|beret:green|multi|bullpup|
paras|Parachute Regiment|para|beret:maroon|multi|bullpup|chute
gurkhas|Gurkhas|ranger|slouch:olive|multi|bullpup|kukri
sbs|SBS|frogman|mask:black|black|smg|scuba
re|Royal Engineers|sapper|helmet:multi|multi|satchel|
guards|Grenadier Guards|guard|bearskin:black|grey|bayonet|
pathfinders|Pathfinders|recon|boonie:multi|multi|bullpup|radio
rifles|The Rifles|line|beret:green|multi|bullpup|
rafregt|RAF Regiment|manpads|beret:digi|multi|manpads|
ranger|Ranger Regiment|commando|beret:grey|multi|rifle|nvg'''
T['fr'] = '''legion|Légion étrangère|ranger|kepi:white|wood|bullpup|
alpins|Chasseurs alpins|mountain|beret:navy|white|bullpup|rope
tdm|Troupes de marine|marine|beret:navy|wood|bullpup|
cdomarine|Commandos Marine|frogman|mask:black|black|smg|scuba
2rep|2e REP|para|beret:green|wood|bullpup|chute
gign|GIGN|ct|helmet:black|navy|smg|shield
cpa10|CPA 10|commando|beret:navy|multi|rifle|nvg
genie|Génie|sapper|helmet:wood|wood|satchel|
13rdp|13e RDP|recon|boonie:wood|wood|rifle|ghillie
1rcp|1er RCP|para|beret:maroon|wood|mg|belt'''
T['de'] = '''fallschirm|Fallschirmjäger|para|beret:maroon|fleck|rifle|chute
gebirgs|Gebirgsjäger|mountain|alpine:grey|fleck|rifle|rope
pzgren|Panzergrenadiere|at|helmet:fleck|fleck|rpg|rockets
jaeger|Jäger|ranger|beret:green|fleck|rifle|
kampfschw|Kampfschwimmer|frogman|mask:black|black|smg|scuba
pioniere|Pioniere|sapper|helmet:fleck|fleck|satchel|
fernspaeher|Fernspäher|recon|boonie:fleck|fleck|rifle|ghillie
gsg9|GSG 9|ct|helmet:green|green|smg|shield
feldjaeger|Feldjäger|border|beret:cream|fleck|smg|
wachbtl|Wachbataillon|guard|beret:green|grey|bayonet|'''
T['it'] = '''bersaglieri|Bersaglieri|ranger|plume:black|wood|rifle|
alpini|Alpini|mountain|alpine:grey|white|rifle|rope
folgore|Folgore|para|beret:maroon|wood|rifle|chute
sanmarco|San Marco|marine|beret:black|navy|rifle|
gis|GIS Carabinieri|ct|helmet:black|navy|smg|shield
lagunari|Lagunari|marine|beret:green|wood|mg|belt
colmoschin|9° Col Moschin|commando|beret:maroon|multi|smg|nvg
granatieri|Granatieri di Sardegna|guard|bearskin:black|navy|bayonet|
guastatori|Guastatori|sapper|helmet:wood|wood|satchel|
tuscania|Tuscania|para|beret:maroon|navy|smg|chute'''
T['es'] = '''legion|La Legión|ranger|cap:green|wood|rifle|
im|Infantería de Marina|marine|helmet:wood|wood|rifle|
bripac|BRIPAC|para|beret:black|wood|rifle|chute
cazadores|Cazadores de Montaña|mountain|beret:green|white|rifle|rope
regulares|Regulares|line|cap:white|desert|rifle|
uei|UEI Guardia Civil|ct|helmet:green|green|smg|shield
fgne|FGNE|frogman|mask:black|black|smg|scuba
zapadores|Zapadores|sapper|helmet:wood|wood|satchel|
guardiareal|Guardia Real|guard|peaked:navy|navy|bayonet|
ezapac|EZAPAC|commando|beret:green|multi|smg|nvg'''
T['pl'] = '''6bpd|Lữ đoàn dù số 6|para|beret:maroon|wood|rifle|chute
podhale|Podhale|mountain|alpine:brown|wood|rifle|rope
formoza|Formoza|frogman|mask:black|black|smg|scuba
komandosi|JW Komandosów|commando|beret:green|multi|rifle|nvg
wot|Phòng vệ lãnh thổ WOT|militia|beret:olive|wood|rifle|
7bow|Phòng thủ bờ biển 7|marine|beret:sky|wood|rifle|
saperzy|Saperzy|sapper|helmet:wood|wood|satchel|
agat|JW Agat|ranger|beret:grey|multi|mg|belt
nil|JW Nil|recon|boonie:multi|multi|rifle|radio
zandarmeria|Żandarmeria|border|beret:maroon|wood|smg|'''
T['se'] = '''kustjagare|Kustjägarna|marine|beret:green|wood|rifle|
fallskarm|Fallskärmsjägarna|para|beret:maroon|wood|rifle|chute
norrland|Norrlandsjägare|mountain|ushanka:white|white|rifle|skis
amfibie|Amfibiekåren|frogman|mask:black|navy|smg|scuba
livgardet|Livgardet|guard|bearskin:black|navy|bayonet|
hemvarnet|Hemvärnet|militia|cap:wood|wood|rifle|
lappland|Lapplandsjägare|recon|hood:white|white|rifle|skis
flygbas|Flygbasjägarna|k9|beret:navy|wood|smg|dog
ingenjor|Ingenjör|sapper|helmet:wood|wood|satchel|
skarpskytt|Bắn tỉa|sniper|hood:white|white|sniper|ghillie'''
T['tr'] = '''komando|Komando|commando|beret:sky|digi|rifle|
amfibi|Amfibi Deniz Piyade|marine|helmet:digi|digi|rifle|
sat|SAT|frogman|mask:black|black|smg|scuba
sas|SAS|sapper|mask:black|navy|satchel|scuba
joh|JÖH|ct|helmet:digi|digi|rifle|nvg
poh|PÖH|ct|balaclava:black|black|smg|shield
dag|Dağ Komando|mountain|beret:sky|white|rifle|rope
hava|Lính dù|para|helmet:digi|digi|rifle|chute
istihkam|İstihkam|sapper|helmet:digi|digi|satchel|
jandarma|Jandarma|border|beret:green|digi|rifle|'''
T['il'] = '''golani|Golani|line|helmet:olive|olive|bullpup|
givati|Givati|ranger|beret:maroon|olive|bullpup|
tzanhanim|Tzanhanim|para|beret:maroon|olive|bullpup|chute
nahal|Nahal|line|beret:green|olive|mg|belt
kfir|Kfir|border|beret:multi|olive|bullpup|
shayetet13|Shayetet 13|frogman|mask:black|black|smg|scuba
shaldag|Shaldag|commando|boonie:olive|olive|rifle|nvg
yahalom|Yahalom|sapper|helmet:olive|olive|satchel|armour
egoz|Egoz|recon|boonie:olive|olive|rifle|ghillie
oketz|Oketz|k9|helmet:olive|olive|smg|dog'''
T['eg'] = '''saka|Sa'ka|commando|beret:maroon|desert|ak|
para|Lính dù|para|beret:maroon|desert|ak|chute
rg|Vệ binh Cộng hoà|guard|beret:navy|desert|bayonet|
marines|Hải quân đánh bộ|marine|helmet:desert|desert|ak|
999|Unit 999|recon|boonie:desert|desert|ak|ghillie
border|Biên phòng|desert|shemagh:white|desert|ak|
engineers|Công binh|sapper|helmet:desert|desert|satchel|
csf|An ninh Trung ương|ct|helmet:black|black|ak|shield
recon|Trinh sát|recon|cap:desert|desert|ak|radio
strela|Phòng không vác vai|manpads|helmet:desert|desert|manpads|'''
T['sa'] = '''sang|Vệ binh Quốc gia|line|shemagh:white|desert|rifle|
royalguard|Vệ binh Hoàng gia|guard|beret:green|sand|bayonet|
para|Lữ đoàn dù 1|para|beret:maroon|desert|rifle|chute
marines|Thuỷ quân lục chiến Hoàng gia|marine|helmet:digi|digi|rifle|
border|Biên phòng|desert|shemagh:white|sand|rifle|
sef|Lực lượng Khẩn cấp Đặc biệt|ct|helmet:black|black|smg|shield
ssf|An ninh Đặc biệt|ct|balaclava:black|tan|smg|nvg
navysf|Đặc nhiệm hải quân|frogman|mask:black|black|smg|scuba
engineers|Công binh|sapper|helmet:desert|desert|satchel|
mountain|Sơn cước biên giới nam|mountain|shemagh:tan|tan|rifle|rope'''
T['ir'] = '''irgc|Vệ binh Cách mạng|line|cap:olive|olive|ak|
basij|Basij|militia|cap:khaki|khaki|ak|
saberin|Saberin|commando|beret:black|wood|ak|nvg
nohed|Lữ đoàn 65 NOHED|para|beret:green|wood|rifle|chute
takavar|Takavaran|marine|beret:navy|wood|ak|
artesh|Bộ binh Artesh|line|helmet:wood|wood|rifle|
border|Biên phòng|border|cap:green|green|ak|
snsf|Đặc nhiệm hải quân IRGC|frogman|mask:black|black|ak|scuba
engineers|Công binh|sapper|helmet:wood|wood|satchel|
misagh|Phòng không vác vai Misagh|manpads|helmet:wood|wood|manpads|'''
T['in'] = '''parasf|Para SF|commando|beret:maroon|wood|bullpup|nvg
garud|Garud|commando|beret:black|digi|bullpup|
gorkha|Gorkha Rifles|ranger|slouch:olive|wood|rifle|kukri
ladakh|Ladakh Scouts|mountain|ushanka:white|white|rifle|rope
rr|Rashtriya Rifles|line|helmet:wood|wood|ak|armour
nsg|NSG Black Cats|ct|balaclava:black|black|smg|shield
ghatak|Ghatak|ranger|helmet:wood|wood|ak|
assam|Assam Rifles|jungle|slouch:jungle|jungle|rifle|
bsf|BSF|border|cap:khaki|khaki|rifle|
sappers|Madras Sappers|sapper|helmet:wood|wood|satchel|'''
T['pk'] = '''ssgn|SSG(N)|frogman|mask:black|black|smg|scuba
ssw|SSW|commando|beret:sky|desert|rifle|nvg
lcb|Light Commando|ranger|beret:maroon|desert|rifle|
nli|Northern Light Infantry|mountain|ushanka:white|white|rifle|rope
fc|Frontier Corps|border|beret:black|khaki|ak|
rangers|Rangers|border|peaked:khaki|khaki|rifle|
marines|Thuỷ quân lục chiến|marine|beret:navy|digi|rifle|
para|Lính dù|para|beret:maroon|desert|rifle|chute
engineers|Công binh|sapper|helmet:desert|desert|satchel|
zarrar|Zarrar|ct|helmet:black|black|smg|shield'''
T['jp'] = '''1stairborne|Lữ đoàn dù số 1|para|helmet:fleck|fleck|rifle|chute
ardb|Lữ đoàn đổ bộ cơ động nhanh|marine|helmet:fleck|fleck|rifle|
ranger|Ranger|ranger|boonie:fleck|fleck|rifle|
sbu|SBU|frogman|mask:black|black|smg|scuba
futsuka|Bộ binh Futsūka|line|helmet:fleck|fleck|rifle|
shisetsu|Công binh Shisetsuka|sapper|helmet:fleck|fleck|satchel|
sat|SAT|ct|helmet:navy|navy|smg|shield
reisen|Đội chiến đấu xứ lạnh|mountain|hood:white|white|rifle|skis
crr|Trung đoàn phản ứng nhanh|at|helmet:fleck|fleck|rpg|rockets
teisatsu|Trinh sát|recon|boonie:fleck|fleck|rifle|ghillie'''
T['kr'] = '''rokmc|Thuỷ quân lục chiến|marine|helmet:digi|digi|rifle|
swc|Lữ đoàn đặc chiến dù|para|beret:black|digi|rifle|chute
udt|UDT/SEAL|frogman|mask:black|black|smg|scuba
susaek|Trinh sát Susaek|recon|boonie:digi|digi|rifle|ghillie
baekgol|Sư đoàn 3 Bạch Cốt|line|helmet:digi|digi|rifle|
engineers|Công binh|sapper|helmet:digi|digi|satchel|
cct|CCT không quân|commando|beret:maroon|digi|rifle|radio
dmz|Cảnh sát DMZ|border|helmet:digi|digi|rifle|
cdc|Phòng vệ thủ đô|guard|beret:black|digi|bayonet|
reserve|Dự bị động viên|militia|cap:wood|wood|rifle|'''
T['kp'] = '''light|Bộ binh nhẹ|ranger|cap:olive|olive|ak|
sniperbde|Lữ đoàn bắn tỉa|sniper|cap:olive|olive|sniper|ghillie
rgb|Trinh sát Tổng cục|recon|cap:wood|wood|ak|radio
navalsniper|Bắn tỉa đổ bộ hải quân|frogman|mask:black|navy|ak|scuba
airsniper|Bắn tỉa đường không|para|helmet:olive|olive|ak|chute
wprg|Xích vệ Công Nông|militia|cap:khaki|khaki|ak|
guardcmd|Bộ Tư lệnh Cận vệ|guard|peaked:olive|olive|bayonet|
border|Biên phòng|border|ushanka:olive|olive|ak|
engineers|Công binh|sapper|helmet:olive|olive|satchel|
mountain|Sơn cước|mountain|ushanka:olive|khaki|ak|rope'''
T['th'] = '''rtmc|Thuỷ quân lục chiến|marine|helmet:digi|digi|rifle|
1sfr|Trung đoàn đặc nhiệm 1|commando|beret:maroon|wood|rifle|nvg
phran|Thahan Phran|jungle|boonie:black|black|rifle|
royalguard|Vệ binh Hoàng gia|guard|bearskin:black|navy|bayonet|
bpp|Cảnh sát biên phòng|border|beret:black|khaki|rifle|
naresuan|Naresuan 261|ct|helmet:black|black|smg|shield
recon|RECON|recon|boonie:digi|digi|rifle|ghillie
paru|PARU|para|beret:black|wood|rifle|chute
engineers|Công binh|sapper|helmet:wood|wood|satchel|
afcdo|Commando không quân|commando|beret:navy|digi|smg|'''
T['id'] = '''marinir|Marinir|marine|beret:maroon|digi|rifle|
kostrad|Kostrad|line|beret:green|wood|rifle|
raider|Raider|ranger|beret:green|wood|rifle|
denjaka|Denjaka|ct|helmet:black|black|smg|shield
kopaska|Kopaska|frogman|mask:black|black|smg|scuba
kopasgat|Kopasgat|commando|beret:cream|digi|rifle|nvg
brimob|Brimob|border|beret:navy|dark|rifle|
pararaider|Para Raider|para|beret:green|wood|rifle|chute
tontaipur|Tontaipur|jungle|boonie:jungle|jungle|rifle|ghillie
zeni|Zeni|sapper|helmet:wood|wood|satchel|'''
T['sg'] = '''guards|Guards|ranger|beret:khaki|digi|bullpup|
sir|Bộ binh SIR|line|helmet:digi|digi|bullpup|
ndu|NDU|frogman|mask:black|black|smg|scuba
gurkha|Gurkha Contingent|guard|slouch:khaki|khaki|rifle|kukri
armoured|Bộ binh thiết giáp|at|helmet:digi|digi|rpg|rockets
engineers|Công binh chiến đấu|sapper|helmet:digi|digi|satchel|
rangers|Rangers|recon|boonie:digi|digi|bullpup|ghillie
sof|Special Operations Force|ct|helmet:black|black|smg|nvg
mp|Quân cảnh|border|beret:navy|digi|smg|
ns|Dự bị NS|militia|cap:digi|digi|bullpup|'''
T['au'] = '''2cdo|2nd Commando|commando|beret:green|multi|rifle|nvg
rar|Bộ binh RAR|line|slouch:khaki|multi|bullpup|
2rar|2RAR đổ bộ|marine|helmet:multi|multi|bullpup|
divers|Clearance Divers|frogman|mask:black|black|smg|scuba
norforce|NORFORCE|desert|slouch:khaki|multi|bullpup|
rae|Công binh RAE|sapper|helmet:multi|multi|satchel|
soer|SOER|sapper|helmet:multi|multi|satchel|armour
reserve|Army Reserve|militia|slouch:khaki|multi|bullpup|
adg|Airfield Defence Guards|k9|beret:navy|multi|smg|dog
pathfinders|Pathfinders|recon|boonie:multi|multi|bullpup|radio'''
T['ca'] = '''csor|CSOR|commando|beret:tan|multi|rifle|nvg
ppcli|PPCLI|line|helmet:wood|wood|rifle|
vandoos|Royal 22e Régiment|line|beret:green|wood|mg|belt
rcr|RCR|at|helmet:wood|wood|rpg|rockets
rangers|Canadian Rangers|mountain|cap:maroon|white|rifle|skis
engineers|Công binh chiến đấu|sapper|helmet:wood|wood|satchel|
pathfinders|Pathfinders|recon|boonie:wood|wood|rifle|radio
para|Lính dù|para|beret:maroon|wood|rifle|chute
divers|Clearance Divers|frogman|mask:black|black|smg|scuba
reserve|Reserve|militia|cap:wood|wood|rifle|'''
T['br'] = '''fuzileiros|Fuzileiros Navais|marine|helmet:digi|digi|rifle|
pqdt|Brigada Paraquedista|para|beret:maroon|wood|rifle|chute
selva|Guerra na Selva|jungle|boonie:jungle|jungle|rifle|machete
comandos|Comandos|commando|beret:black|wood|rifle|nvg
grumec|GRUMEC|frogman|mask:black|black|smg|scuba
bope|BOPE|ct|beret:black|black|rifle|shield
caatinga|Caatinga|desert|slouch:tan|tan|rifle|
montanha|Montanha|mountain|beret:grey|wood|rifle|rope
parasar|PARA-SAR|recon|beret:gold|wood|rifle|radio
engenharia|Engenharia|sapper|helmet:wood|wood|satchel|'''
T['mx'] = '''im|Infantería de Marina|marine|helmet:digi|digi|rifle|
fe|Fuerzas Especiales|commando|beret:green|digi|rifle|nvg
paracaidistas|Fusileros Paracaidistas|para|beret:maroon|digi|rifle|chute
gn|Guardia Nacional|border|cap:white|grey|rifle|
pm|Policía Militar|ct|helmet:white|wood|smg|shield
zapadores|Zapadores|sapper|helmet:wood|wood|satchel|
fealtomando|FE del Alto Mando|ct|balaclava:black|black|smg|nvg
montana|Bộ binh sơn cước|mountain|cap:wood|wood|rifle|rope
presidenciales|Guardias Presidenciales|guard|peaked:olive|olive|bayonet|
recon|Trinh sát|recon|boonie:desert|desert|rifle|ghillie'''
T['za'] = '''parabats|Parabats|para|beret:maroon|wood|rifle|chute
mrs|Maritime Reaction Squadron|marine|beret:navy|wood|rifle|
stf|Special Task Force|ct|helmet:blue|blue|smg|shield
44pf|44 Pathfinders|recon|boonie:wood|wood|rifle|radio
mech|Bộ binh cơ giới|at|helmet:wood|wood|rpg|rockets
light|Bộ binh nhẹ|line|slouch:wood|wood|rifle|
sappers|Sappers|sapper|helmet:wood|wood|satchel|
specinf|Specialist Infantry|k9|slouch:wood|wood|rifle|dog
reserve|Reserve Force|militia|beret:green|wood|rifle|
mp|Quân cảnh|border|beret:maroon|wood|smg|'''
T['cu'] = '''tropasesp|Tropas Especiales|commando|beret:black|olive|ak|nvg
mtt|Milicias de Tropas Territoriales|militia|cap:olive|blue|ak|
ejt|Ejército Juvenil del Trabajo|militia|cap:olive|olive|ak|machete
desembarco|Desembarco y Asalto|marine|beret:navy|olive|ak|
guardafronteras|Guardafronteras|border|cap:green|green|ak|dog
para|Lính dù|para|beret:maroon|olive|ak|chute
frontera|Brigada de la Frontera|line|helmet:olive|olive|ak|
zapadores|Zapadores|sapper|helmet:olive|olive|satchel|
strela|Phòng không vác vai|manpads|helmet:olive|olive|manpads|
far|Bộ binh FAR|line|cap:olive|olive|ak|'''

def rows():
    out = []
    for code, text in T.items():
        lines = [l for l in text.split('\n') if l.strip()]
        assert len(lines) == 10, (code, len(lines))
        for l in lines:
            slug, name, role, hat, vest, weapon, extra = l.split('|'); h, hc = hat.split(':'); assert role in ROLE_KIT, role; assert hc in PAL and vest in PAL, l
            kit = ROLE_KIT[role]
            out.append({'id': f't_{code}_{slug}', 'country': code, 'name': name, 'role': role, 'hat': h, 'hatcol': hc, 'vest': vest, 'weapon': weapon or kit[0], 'extra': extra or kit[1]})
    ids = [r['id'] for r in out]; assert len(set(ids)) == len(ids)
    return out

if __name__ == '__main__':
    r = rows(); json.dump([{k: v for k, v in x.items() if k in ('id', 'country', 'name', 'role', 'weapon')} for x in r], open(sys.argv[1], 'w'), ensure_ascii=False, indent=0); print(len(r), 'troops')
