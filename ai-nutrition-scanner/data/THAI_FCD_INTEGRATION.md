# Thai Food Composition Table (DOH 2018) Integration & Mapping Log

## Primary Authoritative Citation
- **Title (TH):** ตารางแสดงคุณค่าทางโภชนาการของอาหารไทย (พ.ศ. 2561)
- **Title (EN):** *Food Composition Table of Thai Foods* (September 2018, 148 pages)
- **Organization:** สำนักโภชนาการ กรมอนามัย กระทรวงสาธารณสุข (Bureau of Nutrition, Department of Health, Ministry of Public Health, Thailand)
- **Official PDF URL:** https://nutrition2.anamai.moph.go.th/web-upload/6x22caac0452648c8dd1f534819ba2f16c/m_document/31954/13693/file_download/b90ee9b0ea143f5620753a29905d62e0.pdf

---

## Provenance Policy in NutriLens TH
`ai-nutrition-scanner` strictly tracks provenance on every meal record, UI card, and CSV export (`provenance` + `doh_food_ids` columns):

1. **`DOH_THAI_FCD_2018` (15 mapped dishes + standard 0-kcal drinking water):**
   - Values are computed directly from the audited per-100 g edible portion (or per-serving drink) laboratory rows in the DOH 2018 PDF multiplied by documented standard household serving weights (`servingGrams`).
   - Any nutrient marked `-` (*ไม่ได้ทำการวิเคราะห์* / not analyzed) in the DOH 2018 table — including Sugar in prepared one-plate dishes and Sodium/Fiber where omitted — is stored honestly as `null`, displayed as `– (ไม่ได้วิเคราะห์)`, and exported as blank `""` in CSV (never fabricated).
   - Enabled in both **Demo mode** and **AI Vision mode** when every item in the meal tray has a verified DOH 2018 reference.
2. **`ILLUSTRATIVE_FIXTURE_NOT_VALIDATED` (4 unmapped dishes — Demo mode only):**
   - `tom_yum_kung`, `pla_nueng_manao`, `jok_moo_sai_khai`, and `gai_yang` are **not** present as finished prepared dishes in the DOH 2018 PDF. They remain explicitly labeled as illustrative demo fixtures in Demo mode and are **never** emitted as nutrients in AI Vision mode.
3. **`AI_CLASSIFICATION_ONLY_NO_UNVERIFIED_NUTRIENTS`:**
   - Enforced in AI Vision mode whenever a meal contains any of the 4 unmapped dishes or an Open-Vocabulary dish (`unknown` / custom dish outside the 15 mapped DOH entries).
4. **`USER_ENTERED_GDA_LABEL`:**
   - Packaged food nutrients entered/confirmed by the user from physical Thai GDA front-of-pack labels.

---

## Audited 20-Dish Mapping Table (DOH 2018 PDF)

| Catalog ID | Dish (TH) | Status | DOH 2018 Food ID(s) | Book Page(s) | Basis / Serving Weight | Unanalyzed (`null`) in DOH 2018 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `pad_krapow_gai` | ข้าวผัดกะเพราไก่ไข่ดาว | `DOH_THAI_FCD_2018` | `11063`, `14011` | p. 93, p. 118 | `11063` 300 g + `14011` 55 g = 355 g | Sugar, Fiber (egg Na not analyzed) |
| `som_tum_thai` | ส้มตำไทย | `DOH_THAI_FCD_2018` | `11090` | p. 95 | `11090` ส้มตำ ปู-กุ้ง 200 g | Sodium, Sugar |
| `khao_man_gai` | ข้าวมันไก่ | `DOH_THAI_FCD_2018` | `11045` | p. 92 | `11045` ข้าวมันไก่ 300 g | Sugar, Fiber |
| `pad_thai_kung` | ผัดไทยกุ้งสด | `DOH_THAI_FCD_2018` | `11007` | p. 88 | `11007` ก๋วยเตี๋ยวผัดไทย ใส่ไข่ 250 g | Sodium, Sugar |
| `kaeng_khiao_wan_gai` | แกงเขียวหวานไก่ (พร้อมข้าวสวย) | `DOH_THAI_FCD_2018` | `11047` | p. 92 | `11047` ข้าวราดแกงเขียวหวานไก่ 350 g | Sugar |
| `khao_khai_jiao` | ข้าวไข่เจียว | `DOH_THAI_FCD_2018` | `11057` | p. 93 | `11057` ข้าวราดไข่เจียวสมุนไพร 250 g | Sugar, Fiber |
| `kuay_tiao_nam_sai` | ก๋วยเตี๋ยวเส้นเล็กน้ำใส | `DOH_THAI_FCD_2018` | `11018` | p. 89 | `11018` ก๋วยเตี๋ยวเส้นเล็ก หมูเลียง น้ำ 400 g | Sugar, Fiber |
| `pad_see_ew_moo` | ผัดซีอิ๊วหมู | `DOH_THAI_FCD_2018` | `11026` | p. 90 | `11026` ก๋วยเตี๋ยวเส้นใหญ่ ผัดซีอิ๊ว 300 g | Sugar, Fiber |
| `larb_moo` | ลาบหมู | `DOH_THAI_FCD_2018` | `11184` | p. 103 | `11184` ลาบคั่ว หมู 150 g | Sugar |
| `sticky_rice` | ข้าวเหนียวนึ่ง | `DOH_THAI_FCD_2018` | `01039` | p. 10 | `01039` ข้าวเหนียว นึ่ง 100 g | Sodium, Sugar |
| `steamed_jasmine_rice` | ข้าวสวย (ข้าวหอมมะลิ) | `DOH_THAI_FCD_2018` | `01017` | p. 9 | `01017` ข้าวเจ้า นึ่ง 150 g | Sodium, Sugar |
| `boiled_egg` | ไข่ต้ม | `DOH_THAI_FCD_2018` | `08003` | p. 74 | `08003` ไข่ไก่ ทั้งฟอง 55 g | Sugar |
| `banana_fresh` | กล้วยหอม / กล้วยน้ำว้าสด | `DOH_THAI_FCD_2018` | `05021` | p. 45 | `05021` กล้วยหอม สุก 100 g | Sodium, Sugar |
| `mango_sticky_rice` | ข้าวเหนียวมะม่วง | `DOH_THAI_FCD_2018` | `12021`, `05093` | p. 110, p. 50 | `12021` 120 g + `05093` 120 g = 240 g | Sodium, Sugar (not analyzed in `12021`) |
| `thai_iced_tea` | ชาไทยเย็น (หวานปกติ) | `DOH_THAI_FCD_2018` | `14058` | p. 121 | `14058` ชาเย็นนมสด 1 แก้ว (20 oz) | Sodium, Fiber |
| `drinking_water` | น้ำเปล่า / ชาไม่หวาน | Verified Reference | — | — | Standard 0-kcal drinking water (250 mL) | None |
| `tom_yum_kung` | ต้มยำกุ้งน้ำใส | `ILLUSTRATIVE_FIXTURE_NOT_VALIDATED` | — | — | Not in DOH 2018 prepared-dish table; awaiting INMU Thai FCD v3 | Demo-only fixture |
| `pla_nueng_manao` | ปลานึ่งมะนาว | `ILLUSTRATIVE_FIXTURE_NOT_VALIDATED` | — | — | Not in DOH 2018 prepared-dish table; awaiting INMU Thai FCD v3 | Demo-only fixture |
| `jok_moo_sai_khai` | โจ๊กหมูใส่ไข่ | `ILLUSTRATIVE_FIXTURE_NOT_VALIDATED` | — | — | Not in DOH 2018 prepared-dish table; awaiting INMU Thai FCD v3 | Demo-only fixture |
| `gai_yang` | ไก่ย่าง (ส่วนสะโพก/อก) | `ILLUSTRATIVE_FIXTURE_NOT_VALIDATED` | — | — | Not in DOH 2018 prepared-dish table; awaiting INMU Thai FCD v3 | Demo-only fixture |

---

## Future Extension (INMU Thai FCD Online v3 & Thai DRI 2563)
- Map the remaining 4 dishes (`tom_yum_kung`, `pla_nueng_manao`, `jok_moo_sai_khai`, `gai_yang`) and fill unanalyzed Sugar/Sodium cells once verified records from **Institute of Nutrition, Mahidol University (INMU) Thai FCD Online v3** are reviewed and licensed.
- Align age-band targets (`AGE_GOAL_PROFILES`) with **Thai DRI 2563** (*ปริมาณสารอาหารอ้างอิงที่ควรได้รับประจำวันสำหรับคนไทย พ.ศ. 2563*, Bureau of Nutrition, DOH).
