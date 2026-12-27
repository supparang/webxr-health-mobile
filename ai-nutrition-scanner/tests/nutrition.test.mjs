import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROVENANCE,
  THAI_FOOD_CATALOG,
  UNKNOWN_DISH_ID,
  buildMealRecord,
  clampPortionMultiplier,
  demoClassifyImage,
  detectTrayAllergens,
  evaluateGdaLabel,
  getDishById,
  lookupBarcodeFixture,
  recordsToCsv,
  resolveGoalProfile,
  scaleComboNutrition,
  scaleNutrition,
  searchDishes,
  summarizeDailyRecords,
  summarizeSevenDayTrend,
  updateMealRecord,
} from '../nutrition.js';

test('THAI_FOOD_CATALOG has 20 unique dishes with audited DOH 2018 provenance metadata', () => {
  assert.equal(THAI_FOOD_CATALOG.length, 20);
  const ids = new Set(THAI_FOOD_CATALOG.map((d) => d.id));
  assert.equal(ids.size, 20);
  let dohMappedCount = 0;
  let illustrativeCount = 0;
  for (const dish of THAI_FOOD_CATALOG) {
    assert.ok(dish.nameTh.length > 0);
    assert.ok(dish.servingGrams > 0);
    assert.ok(dish.illustrativeNutrients.kcal >= 0);
    assert.ok(dish.reference && dish.reference.source);
    if (dish.reference.dohFoodIds.length > 0) {
      assert.equal(dish.reference.source, PROVENANCE.DOH_THAI_FCD_2018);
      dohMappedCount += 1;
    } else if (dish.reference.source === PROVENANCE.ILLUSTRATIVE_DEMO) {
      illustrativeCount += 1;
    }
  }
  assert.equal(dohMappedCount, 15, '15 dishes must carry verified DOH 2018 Food IDs');
  assert.equal(illustrativeCount, 4, '4 dishes absent from DOH 2018 remain illustrative-only');
});

test('searchDishes filters by Thai/English query and category group', () => {
  const byThai = searchDishes('ไก่ย่าง');
  assert.equal(byThai.length, 1);
  assert.equal(byThai[0].id, 'gai_yang');

  const noodles = searchDishes('', 'noodle');
  assert.ok(noodles.length >= 3);
  assert.ok(noodles.every((d) => d.categoryGroup === 'noodle'));
});

test('scaleNutrition scales DOH 2018 data linearly, preserves null unanalyzed fields, and computes traffic light levels', () => {
  const krapow = getDishById('pad_krapow_gai');
  assert.ok(krapow);

  const half = scaleNutrition(krapow, 0.5);
  assert.equal(half.kcal, Math.round(krapow.illustrativeNutrients.kcal * 0.5));
  assert.equal(half.estimatedGrams, Math.round(krapow.servingGrams * 0.5));
  assert.equal(half.provenance, PROVENANCE.DOH_THAI_FCD_2018);
  assert.deepEqual(half.dohFoodIds, ['11063', '14011']);
  assert.equal(half.sugarG, null, 'Unanalyzed DOH sugar field must remain null');
  assert.equal(half.levels.sugar, 'unknown');
  assert.equal(half.macroShares.proteinPct + half.macroShares.carbsPct + half.macroShares.fatPct, 100);

  assert.equal(clampPortionMultiplier(0.01), 0.25);
  assert.equal(clampPortionMultiplier(99), 4);

  const tea = getDishById('thai_iced_tea');
  const teaScaled = scaleNutrition(tea, 1);
  assert.equal(teaScaled.provenance, PROVENANCE.DOH_THAI_FCD_2018);
  assert.deepEqual(teaScaled.dohFoodIds, ['14058']);
  assert.equal(teaScaled.levels.sugar, 'high');
  assert.equal(teaScaled.sodiumMg, null);
  assert.equal(teaScaled.levels.sodium, 'unknown');
});

test('scaleComboNutrition aggregates multi-dish Thai meal tray and detects user allergens', () => {
  const goal = resolveGoalProfile({
    profileId: 'child_p1_p3',
    allergens: ['peanut', 'shellfish'],
  });
  assert.equal(goal.kcal, 1400);
  assert.equal(goal.sodiumMg, 1200);

  const tray = [
    { foodId: 'som_tum_thai', portionMultiplier: 1 },
    { foodId: 'sticky_rice', portionMultiplier: 1 },
    { foodId: 'gai_yang', portionMultiplier: 1 },
  ];

  const combo = scaleComboNutrition(tray, goal);
  assert.equal(combo.kcal, 170 + 230 + 255);
  assert.equal(combo.provenance, PROVENANCE.ILLUSTRATIVE_DEMO, 'Mixed tray containing unmapped Gai Yang stays illustrative');
  assert.deepEqual(combo.dohFoodIds, ['11090', '01039']);
  assert.ok(combo.incompleteFields.includes('sodiumMg'));
  assert.deepEqual(combo.foodGroups, [1, 2, 3, 4, 5]);
  assert.deepEqual(combo.matchedAllergens.sort(), ['peanut', 'shellfish']);
  assert.deepEqual(detectTrayAllergens(tray, goal).sort(), ['peanut', 'shellfish']);

  // verifiedOnly rejects tray containing unmapped dish (gai_yang)
  assert.equal(scaleComboNutrition(tray, goal, { verifiedOnly: true }), null);
});

test('Barcode lookup and Thai GDA label evaluation track provenance accurately', () => {
  const milk = lookupBarcodeFixture('8850123456012');
  assert.ok(milk);
  assert.match(milk.productNameTh, /นมโคแท้จืด/);

  const userGda = evaluateGdaLabel({
    productNameTh: 'นมถั่วเหลืองหวานน้อย',
    kcal: 120,
    sugarG: 6,
    fatG: 3.5,
    sodiumMg: 85,
    proteinG: 8,
    servingsEaten: 1.5,
    fromFixture: false,
  });
  assert.equal(userGda.kcal, 180);
  assert.equal(userGda.sugarG, 9);
  assert.equal(userGda.provenance, PROVENANCE.USER_GDA_LABEL);

  const gdaRec = buildMealRecord({
    mode: 'gda',
    gdaData: {
      productNameTh: 'นมถั่วเหลืองหวานน้อย',
      kcal: 120,
      sugarG: 6,
      fatG: 3.5,
      sodiumMg: 85,
      proteinG: 8,
      servingsEaten: 1,
      fromFixture: false,
    },
    mealType: 'snack',
  });
  assert.equal(gdaRec.mode, 'gda');
  assert.equal(gdaRec.provenance, PROVENANCE.USER_GDA_LABEL);
  assert.equal(gdaRec.nutrients.kcal, 120);
});

test('demoClassifyImage matches preset, filename keywords, and stays honest on generic uploads', () => {
  const preset = demoClassifyImage({ presetId: 'som_tum_thai' });
  assert.equal(preset.outcome, 'matched');
  assert.equal(preset.foodId, 'som_tum_thai');

  const byFile = demoClassifyImage({ filename: 'my_tomyum_lunch.jpg' });
  assert.equal(byFile.outcome, 'matched');
  assert.equal(byFile.foodId, 'tom_yum_kung');

  const generic = demoClassifyImage({ filename: 'IMG_20261126_123456.jpg' });
  assert.equal(generic.outcome, 'uncertain');
  assert.equal(generic.foodId, UNKNOWN_DISH_ID);
});

test('AI mode uses verified DOH 2018 records ONLY for mapped dishes and NEVER attaches mock nutrients for unmapped/unknown dishes', () => {
  // 1. Verified DOH 2018 combo in AI mode -> attaches audited DOH 2018 nutrients
  const aiDohRecord = buildMealRecord({
    mode: 'ai',
    items: [
      { foodId: 'pad_krapow_gai', portionMultiplier: 1 },
      { foodId: 'boiled_egg', portionMultiplier: 1 },
    ],
    mealType: 'lunch',
    scanOutcome: 'matched',
    confidence: 0.93,
    timestamp: '2026-11-26T05:30:00.000Z',
  });
  assert.equal(aiDohRecord.mode, 'ai');
  assert.equal(aiDohRecord.provenance, PROVENANCE.DOH_THAI_FCD_2018);
  assert.deepEqual(aiDohRecord.dohFoodIds, ['11063', '14011', '08003']);
  assert.equal(aiDohRecord.nutrients.kcal, 668 + 79);
  assert.equal(aiDohRecord.nutrients.sugarG, null);

  // 2. Unmapped dish (tom_yum_kung) or unknown dish in AI mode -> STRICTLY classification-only
  const aiUnmappedRecord = buildMealRecord({
    mode: 'ai',
    items: [
      { foodId: 'tom_yum_kung', portionMultiplier: 1.5 },
      { foodId: 'steamed_jasmine_rice', portionMultiplier: 1 },
    ],
    mealType: 'lunch',
    note: '=SUM(A1:A2)',
    scanOutcome: 'matched',
    confidence: 0.91,
    timestamp: '2026-11-26T05:30:00.000Z',
  });

  assert.equal(aiUnmappedRecord.mode, 'ai');
  assert.equal(aiUnmappedRecord.provenance, PROVENANCE.AI_CLASSIFICATION_ONLY);
  assert.equal(aiUnmappedRecord.nutrients, null);
  assert.equal(aiUnmappedRecord.foodNameTh, 'ต้มยำกุ้งน้ำใส + ข้าวสวย (ข้าวหอมมะลิ)');

  const editedAi = updateMealRecord(aiUnmappedRecord, { portionMultiplier: 2, note: 'แก้ไขแล้ว' });
  assert.equal(editedAi.nutrients, null);
  assert.equal(editedAi.provenance, PROVENANCE.AI_CLASSIFICATION_ONLY);

  const demoRecord = buildMealRecord({
    mode: 'demo',
    foodId: 'som_tum_thai',
    portionMultiplier: 1,
    mealType: 'dinner',
    note: 'หวานน้อย',
    scanOutcome: 'matched',
    confidence: 0.92,
    timestamp: '2026-11-26T11:00:00.000Z',
  });

  const editedDemo = updateMealRecord(demoRecord, { portionMultiplier: 2, mealType: 'lunch' });
  assert.equal(editedDemo.nutrients.kcal, 340);
  assert.equal(editedDemo.mealType, 'lunch');

  const summary = summarizeDailyRecords(
    [aiUnmappedRecord, editedDemo],
    editedDemo.dateKey
  );
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.demoEstimatedCount, 1);
  assert.equal(summary.aiClassificationOnlyCount, 1);
  assert.equal(summary.kcal, 340);

  const trend = summarizeSevenDayTrend(
    [aiUnmappedRecord, editedDemo],
    new Date('2026-11-26T12:00:00.000Z')
  );
  assert.equal(trend.length, 7);
  assert.equal(trend[6].kcal, 340);
  assert.equal(trend[6].totalCount, 2);

  const csv = recordsToCsv([aiUnmappedRecord, editedDemo, aiDohRecord]);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM for Thai Excel compatibility');

  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, 4);
  const headers = lines[0].split(',');
  assert.ok(headers.includes('doh_food_ids'));

  const aiUnmappedCols = lines[1].split(',');
  for (let i = 12; i <= 18; i += 1) {
    assert.equal(aiUnmappedCols[i], '', `AI classification-only CSV nutrient column ${i} must be blank`);
  }
  assert.equal(aiUnmappedCols[19], "'=SUM(A1:A2)");

  const aiDohCols = lines[3].split(',');
  assert.equal(aiDohCols[4], PROVENANCE.DOH_THAI_FCD_2018);
  assert.equal(aiDohCols[5], '11063|14011|08003');
  assert.equal(aiDohCols[12], String(668 + 79));
  assert.equal(aiDohCols[17], '', 'Unanalyzed DOH sugar must export blank');
});
