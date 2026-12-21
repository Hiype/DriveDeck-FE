import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCanonicalUrlHash,
  isHostAllowed,
  normalizeBodyStyle,
  normalizeColor,
  normalizeDrivetrain,
  normalizeEngineType,
  normalizeTaValidity,
  normalizeTransmission,
  normalizeVin,
  parseDisplacementL,
  parseMileageKm,
  parsePowerKw,
  parsePriceEur,
  parseYear,
} from './collector/types';
import {
  extractSsComNextPageUrl,
  isSsComListingInactive,
  isSsComPerkuPrice,
  parseSsComDetailHtml,
  parseSsComIndexHtml,
} from './collector/parsers/ssCom';
import {
  extractDetailLinksFromCatalogHtml,
  parseStructuredListingsFromHtml,
} from './collector/parsers/genericStructured';
import { getCollectorSource, SS_COM_FULL_SCAN_URLS } from './collector/sources';
import {
  hasPlusAccess,
  hasUltimateAccess,
  resolveEffectiveTier,
} from './server/entitlements';

describe('collector normalizers and safety guards', () => {
  it('parses Latvian prices, years, mileage, power, displacement, and TA validity', () => {
    assert.equal(parsePriceEur('14 900 €'), 14900);
    assert.equal(parsePriceEur('EUR 8,500.00'), 8500);
    assert.equal(parsePriceEur('50'), 0);
    assert.equal(parseYear('2021 gads'), 2021);
    assert.equal(parseMileageKm('145 tūkst. km'), 145000);
    assert.equal(parseMileageKm('89 200 km'), 89200);
    assert.equal(parseDisplacementL('2.0 dīzelis'), 2.0);
    assert.equal(parseDisplacementL('1998 cm³'), 2.0);
    assert.equal(parsePowerKw('140 kW / 190 zs'), 140);
    assert.equal(parsePowerKw('150 zs'), 110);
    assert.equal(normalizeEngineType('Dīzelis 2.0'), 'Diesel');
    assert.equal(normalizeEngineType('Plug-in hibrīds'), 'Plug-in Hybrid');
    assert.equal(normalizeEngineType('Elektriskais'), 'Electric');
    assert.equal(normalizeTransmission('Automāts 8 ātr.'), 'Automatic');
    assert.equal(normalizeTransmission('Manuālā 6 ātr.'), 'Manual');
    assert.equal(normalizeDrivetrain('xDrive pilnpiedziņa'), 'AWD / 4x4');
    assert.equal(normalizeBodyStyle('Apvidus'), 'SUV');
    assert.equal(normalizeColor('Melna metālika'), 'Black');
    assert.equal(normalizeTaValidity('09.2027'), '09.2027');
    assert.equal(normalizeVin('wba3a5c50cf256987'), 'WBA3A5C50CF256987');
    assert.equal(normalizeVin('short'), null);
  });

  it('enforces domain allowlists and stable tracking-stripped URL hashes', () => {
    assert.equal(isHostAllowed('https://www.ss.com/lv/transport/cars/', ['ss.com']), true);
    assert.equal(isHostAllowed('https://evil.example.com/ss.com', ['ss.com']), false);

    const h1 = computeCanonicalUrlHash('https://www.ss.com/msg/lv/transport/cars/bmw/x5/abc.html?utm_source=test');
    const h2 = computeCanonicalUrlHash('https://ss.com/msg/lv/transport/cars/bmw/x5/abc.html');
    assert.equal(h1, h2);
  });
});

describe('SS.COM programmatic HTML parser', () => {
  it('extracts index rows and detailed car metrics with zero AI', () => {
    const indexHtml = `
      <table>
        <tr id="tr_123456">
          <td><input type="checkbox" /></td>
          <td class="msga2"><a href="/msg/lv/transport/cars/volkswagen/golf/abcd1.html"><img class="isfoto" src="https://i.ss.com/gallery/1.th2.jpg" /></a></td>
          <td class="msg2"><a class="am" href="/msg/lv/transport/cars/volkswagen/golf/abcd1.html">Lielisks Golf 7 R-Line</a></td>
          <td class="msga2-o">2019</td>
          <td class="msga2-o">2.0D</td>
          <td class="msga2-o">120 tūkst.</td>
          <td class="msga2-r">15 900 €</td>
        </tr>
      </table>
    `;

    const rows = parseSsComIndexHtml(indexHtml);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].externalId, 'abcd1');
    assert.equal(rows[0].makeHint, 'Volkswagen');
    assert.equal(rows[0].modelHint, 'Golf');
    assert.equal(rows[0].year, 2019);
    assert.equal(rows[0].priceEur, 15900);
    assert.equal(rows[0].mileageKm, 120000);

    const detailHtml = `
      <div id="msg_div_msg">
        Labā stāvoklī, viens īpašnieks, 150 zs, pilna servisa vēsture.
        <table class="options_list">
          <tr><td class="ads_opt_name">Marka:</td><td class="ads_opt" id="tdo_31">Volkswagen Golf</td></tr>
          <tr><td class="ads_opt_name">Izlaiduma gads:</td><td class="ads_opt" id="tdo_18">2019</td></tr>
          <tr><td class="ads_opt_name">Motors:</td><td class="ads_opt" id="tdo_15">2.0 dīzelis</td></tr>
          <tr><td class="ads_opt_name">Ātr.kārba:</td><td class="ads_opt" id="tdo_35">Automāts</td></tr>
          <tr><td class="ads_opt_name">Nobraukums, km:</td><td class="ads_opt" id="tdo_16">120 500</td></tr>
          <tr><td class="ads_opt_name">Krāsa:</td><td class="ads_opt" id="tdo_17">Melna</td></tr>
          <tr><td class="ads_opt_name">Virsbūves tips:</td><td class="ads_opt" id="tdo_32">Hečbeks</td></tr>
          <tr><td class="ads_opt_name">Tehniskā apskate:</td><td class="ads_opt" id="tdo_223">11.2027</td></tr>
          <tr><td class="ads_opt_name">Pilsēta:</td><td class="ads_opt" id="tdo_20">Rīga</td></tr>
        </table>
      </div>
      <span id="tdo_8">15 900 €</span>
      <div class="pic_dv_thumbnail">
        <a href="https://i.ss.com/gallery/1.800.jpg"><img src="https://i.ss.com/gallery/1.th2.jpg" /></a>
      </div>
    `;

    const parsed = parseSsComDetailHtml(detailHtml, rows[0].url, rows[0]);
    assert.ok(parsed);
    assert.equal(parsed.make, 'Volkswagen');
    assert.equal(parsed.model, 'Golf');
    assert.equal(parsed.year, 2019);
    assert.equal(parsed.priceEur, 15900);
    assert.equal(parsed.engineType, 'Diesel');
    assert.equal(parsed.engineDisplacementL, 2.0);
    assert.equal(parsed.transmission, 'Automatic');
    assert.equal(parsed.mileageKm, 120500);
    assert.equal(parsed.color, 'Black');
    assert.equal(parsed.bodyStyle, 'Hatchback');
    assert.equal(parsed.taValidUntil, '11.2027');
    assert.equal(parsed.city, 'Rīga');
    assert.equal(parsed.powerKw, 110);
    assert.deepEqual(parsed.images, ['https://i.ss.com/gallery/1.800.jpg']);
  });

  it('prefers the explicit model field over an SS.COM URL slug', () => {
    const detailHtml = `
      <table class="options_list">
        <tr><td class="ads_opt_name">Marka:</td><td class="ads_opt">Volkswagen</td></tr>
        <tr><td class="ads_opt_name">Modelis:</td><td class="ads_opt">Scirocco</td></tr>
        <tr><td class="ads_opt_name">Izlaiduma gads:</td><td class="ads_opt">1981</td></tr>
        <tr><td class="ads_opt_name">Motors:</td><td class="ads_opt">1.6 benzīns</td></tr>
      </table>
      <span id="tdo_8">3 200 €</span>
    `;

    const parsed = parseSsComDetailHtml(
      detailHtml,
      'https://www.ss.com/msg/lv/transport/cars/retro-cars/cckple.html'
    );

    assert.ok(parsed);
    assert.equal(parsed.make, 'Volkswagen');
    assert.equal(parsed.model, 'Scirocco');
    assert.match(parsed.title, /1981 Volkswagen Scirocco/);
    assert.doesNotMatch(parsed.title, /Cckple\.Html/i);
  });

  it('discovers pagination links for full-catalog crawls', () => {
    const first = `<a class="navi" href="/lv/transport/cars/page861.html">prev</a>
      <a class="navi" rel="next" href="/lv/transport/cars/page2.html">next</a>`;
    assert.equal(
      extractSsComNextPageUrl(first, 'https://www.ss.com/lv/transport/cars/'),
      'https://www.ss.com/lv/transport/cars/page2.html'
    );
    assert.equal(
      extractSsComNextPageUrl(first, 'https://www.ss.com/lv/transport/cars/page2.html'),
      null
    );
    const last = `<a class="navi" href="/lv/transport/cars/page860.html">prev</a>`;
    assert.equal(
      extractSsComNextPageUrl(last, 'https://www.ss.com/lv/transport/cars/page861.html'),
      null
    );
  });

  it('keeps every image, feature, title, and description value without truncation', () => {
    const imagesHtml = Array.from(
      { length: 20 },
      (_, i) => `<a href="https://i.ss.com/gallery/${i + 1}.800.jpg">img</a>`
    ).join('');
    const featuresHtml = Array.from(
      { length: 30 },
      (_, i) =>
        `<tr><td class="ads_opt_name">Feature ${i + 1}:</td><td class="ads_opt">ir</td></tr>`
    ).join('');
    const longModel = 'Model-' + 'X'.repeat(200);
    const longDescription = 'D'.repeat(3000);

    const detailHtml = `
      <div id="msg_div_msg">
        ${longDescription}
        <table class="options_list">
          <tr><td class="ads_opt_name">Marka:</td><td class="ads_opt" id="tdo_31">Volkswagen ${longModel}</td></tr>
          <tr><td class="ads_opt_name">Izlaiduma gads:</td><td class="ads_opt" id="tdo_18">2019</td></tr>
          <tr><td class="ads_opt_name">Motors:</td><td class="ads_opt" id="tdo_15">2.0 dīzelis</td></tr>
          ${featuresHtml}
        </table>
      </div>
      <span id="tdo_8">15 900 €</span>
      <div class="pic_dv_thumbnail">${imagesHtml}</div>
    `;

    const parsed = parseSsComDetailHtml(detailHtml, 'https://www.ss.com/msg/lv/transport/cars/volkswagen/golf/abcd1.html');
    assert.ok(parsed);
    assert.equal(parsed.images.length, 20);
    assert.equal(parsed.categorizedFeatures[0].items.length, 30);
    assert.equal(parsed.description, longDescription);
    assert.ok(parsed.title.length > 200);
    assert.ok(parsed.title.includes(longModel));
  });

  it('skips pērku wanted ads and duplicate index rows with parse stats', () => {
    assert.equal(isSsComPerkuPrice('Pērku'), true);
    assert.equal(isSsComPerkuPrice('perku'), true);
    assert.equal(isSsComPerkuPrice('PĒRKU'), true);
    assert.equal(isSsComPerkuPrice('15 900 €'), false);
    assert.equal(isSsComPerkuPrice(''), false);

    const indexHtml = `
      <table>
        <tr id="tr_1">
          <td class="msg2"><a class="am" href="/msg/lv/transport/cars/audi/a4/aaa111.html">Audi A4</a></td>
          <td class="msga2-o">2019</td>
          <td class="msga2-o">2.0D</td>
          <td class="msga2-o">120 tūkst.</td>
          <td class="msga2-r">15 900 €</td>
        </tr>
        <tr id="tr_2">
          <td class="msg2"><a class="am" href="/msg/lv/transport/cars/audi/a4/bbb222.html">Pērku Audi A4</a></td>
          <td class="msga2-o">2020</td>
          <td class="msga2-r">Pērku</td>
        </tr>
        <tr id="tr_3">
          <td class="msg2"><a class="am" href="/msg/lv/transport/cars/audi/a4/aaa111.html">Audi A4 duplicate</a></td>
          <td class="msga2-o">2019</td>
          <td class="msga2-r">15 900 €</td>
        </tr>
      </table>
    `;
    const stats = {};
    const rows = parseSsComIndexHtml(indexHtml, 'https://www.ss.com/lv/transport/cars/audi/', stats);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].externalId, 'aaa111');
    assert.equal(rows[0].priceEur, 15900);
    assert.deepEqual(stats, { perkuSkipped: 1, duplicatesSkipped: 1 });
  });

  it('rejects archived and pērku detail pages', () => {
    const activeHtml = `
      <div id="msg_div_msg">Labā stāvoklī.
        <table class="options_list">
          <tr><td class="ads_opt_name">Marka:</td><td class="ads_opt" id="tdo_31">Audi A4</td></tr>
        </table>
      </div>
      <span id="tdo_8">Pērku</span>
    `;
    assert.equal(
      parseSsComDetailHtml(activeHtml, 'https://www.ss.com/msg/lv/transport/cars/audi/a4/aaa111.html'),
      null
    );

    const archivedHtml = `
      <html><body>
        <div class="msg">Rādīšanas termiņš ir beidzies,&nbsp;sludinājums atrodas <b>arhīvā</b></div>
        <span id="tdo_8">15 900 €</span>
      </body></html>
    `;
    assert.equal(isSsComListingInactive(archivedHtml), true);
    assert.equal(isSsComListingInactive('<script>Rādīšanas termiņš ir beidzies, sludinājums atrodas arhīvā</script>'), false);
    assert.equal(isSsComListingInactive('<div id="msg_div_msg">Active listing</div>'), false);
    assert.equal(
      parseSsComDetailHtml(archivedHtml, 'https://www.ss.com/msg/lv/transport/cars/audi/a4/aaa111.html'),
      null
    );
  });

  it('exposes the complete ss.com maker and category full-scan catalog', () => {
    const source = getCollectorSource('ss.com');
    assert.ok(source);
    const expectedSlugs = [
      'alfa-romeo', 'audi', 'bmw', 'chevrolet', 'chrysler', 'citroen', 'cupra', 'dacia',
      'dodge', 'fiat', 'ford', 'honda', 'hyundai', 'jaguar', 'jeep', 'kia', 'lancia',
      'land-rover', 'lexus', 'mazda', 'mercedes', 'mini', 'mitsubishi', 'nissan', 'opel',
      'peugeot', 'porsche', 'renault', 'saab', 'seat', 'skoda', 'subaru', 'suzuki', 'tesla',
      'toyota', 'volkswagen', 'volvo', 'gaz', 'vaz', 'others', 'exclusive-cars',
      'electric-cars', 'retro-cars', 'sport-cars', 'tuned-cars',
    ];
    assert.equal(SS_COM_FULL_SCAN_URLS.length, expectedSlugs.length);
    assert.deepEqual(
      source.fullScanUrls,
      expectedSlugs.map((slug) => `https://www.ss.com/lv/transport/cars/${slug}/`)
    );
  });
});

describe('JSON-LD dealer/reseller parser', () => {
  it('parses structured Car JSON-LD and extracts allowlisted detail links', () => {
    const source = getCollectorSource('longo.lv')!;
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Car",
              "name": "Toyota RAV4 Hybrid",
              "brand": { "@type": "Brand", "name": "Toyota" },
              "model": "RAV4",
              "vehicleModelDate": 2022,
              "fuelType": "Hybrid",
              "vehicleTransmission": "Automatic",
              "driveWheelConfiguration": "AWD",
              "bodyType": "SUV",
              "color": "Silver",
              "sku": "LNG-991",
              "mileageFromOdometer": { "@type": "QuantitativeValue", "value": 42000 },
              "image": ["https://longo.lv/images/rav4-1.jpg"],
              "url": "https://longo.lv/katalogs/toyota-rav4-991",
              "offers": { "@type": "Offer", "price": 27900, "priceCurrency": "EUR" }
            }
          </script>
        </head>
        <body>
          <a href="/katalogs/toyota-rav4-991">RAV4</a>
          <a href="https://other-site.example/katalogs/bad">External</a>
          <a href="/kontakti">Contacts</a>
        </body>
      </html>
    `;

    const items = parseStructuredListingsFromHtml(html, 'https://longo.lv/katalogs', source);
    assert.equal(items.length, 1);
    assert.equal(items[0].make, 'Toyota');
    assert.equal(items[0].model, 'RAV4');
    assert.equal(items[0].priceEur, 27900);
    assert.equal(items[0].engineType, 'Hybrid');
    assert.equal(items[0].drivetrain, 'AWD / 4x4');
    assert.equal(items[0].mileageKm, 42000);
    assert.equal(items[0].sellerType, 'dealer');

    const links = extractDetailLinksFromCatalogHtml(html, 'https://longo.lv/katalogs', source);
    assert.deepEqual(links, ['https://longo.lv/katalogs/toyota-rav4-991']);
  });
});

describe('subscription entitlement resolution', () => {
  it('enforces tier hierarchy and admin overrides cleanly', () => {
    assert.equal(resolveEffectiveTier({ tier: 'plus', status: 'active' }), 'plus');
    assert.equal(resolveEffectiveTier({ tier: 'ultimate', status: 'trialing' }), 'ultimate');
    assert.equal(resolveEffectiveTier({ tier: 'plus', status: 'revoked' }), 'free');
    assert.equal(
      resolveEffectiveTier({
        tier: 'plus',
        status: 'canceled',
        currentPeriodEnd: new Date(Date.now() + 86_400_000),
      }),
      'plus'
    );
    assert.equal(
      resolveEffectiveTier({
        tier: 'plus',
        status: 'canceled',
        currentPeriodEnd: new Date(Date.now() - 86_400_000),
      }),
      'free'
    );
    assert.equal(
      resolveEffectiveTier({ tier: 'free', status: 'free', adminOverrideTier: 'ultimate' }),
      'ultimate'
    );

    assert.equal(hasPlusAccess('free'), false);
    assert.equal(hasPlusAccess('plus'), true);
    assert.equal(hasPlusAccess('ultimate'), true);
    assert.equal(hasUltimateAccess('plus'), false);
    assert.equal(hasUltimateAccess('ultimate'), true);
  });

  it('PAYWALL_ENABLED flag opens All cars and Ultimate filters when disabled', async () => {
    const { isPaywallEnabled, buildFreeSubscriptionSummary } = await import(
      './server/entitlements'
    );
    const prev = process.env.PAYWALL_ENABLED;
    try {
      delete process.env.PAYWALL_ENABLED;
      assert.equal(isPaywallEnabled(), false);
      const openSummary = buildFreeSubscriptionSummary();
      assert.equal(openSummary.paywallEnabled, false);
      assert.equal(openSummary.effectiveTier, 'ultimate');
      assert.equal(openSummary.polarConfigured, false);

      process.env.PAYWALL_ENABLED = 'false';
      assert.equal(isPaywallEnabled(), false);
      assert.equal(buildFreeSubscriptionSummary().effectiveTier, 'ultimate');

      process.env.PAYWALL_ENABLED = 'true';
      assert.equal(isPaywallEnabled(), true);
      const gatedSummary = buildFreeSubscriptionSummary();
      assert.equal(gatedSummary.paywallEnabled, true);
      assert.equal(gatedSummary.effectiveTier, 'free');
    } finally {
      if (prev === undefined) delete process.env.PAYWALL_ENABLED;
      else process.env.PAYWALL_ENABLED = prev;
    }
  });
});
