import { DEFAULT_EXPENSE_CATEGORIES } from "@stylish-world/shared";
import { newId } from "../../lib/ids.js";
import type { SqlExecutor } from "../connection.js";
import { rebuildSearchIndex } from "../sqlite-specific/index.js";

export interface SeedOptions {
  ownerEmail?: string;
  storeStateCode?: string;
}

export async function seedDatabase(
  sqlite: SqlExecutor,
  opts: SeedOptions = {},
): Promise<void> {
  const existingProducts = await sqlite.get<{ c: number }>(
    `SELECT COUNT(*) as c FROM products`,
  );
  if ((existingProducts?.c ?? 0) > 0) return;

  const ownerEmail = (opts.ownerEmail ?? "owner@stylishworld.in").toLowerCase();
  const storeStateCode = opts.storeStateCode ?? "24";

  await sqlite.transaction(async (tx) => {
    // 1. Default settings
    const defaultSettings: Record<string, unknown> = {
      store: {
        name: "Stylish World",
        legalName: "Stylish World Retail",
        email: "support@thestylishworld.in",
        phone: "+91 98250 00000",
        address: "CG Road, Ahmedabad, Gujarat 380009",
        stateCode: storeStateCode,
        gstin: "24AABCS1429B1Z5",
        invoicePrefix: "SW",
        grievanceOfficer: "Vidit Shah (support@thestylishworld.in)",
      },
      shipping: {
        flatRatePaise: 9900,
        freeAbovePaise: 199900,
        shippingTaxRateBp: 1800,
        hideOutOfStock: false,
      },
      cod: {
        enabled: true,
        verificationRequired: false,
        feePaise: 4900,
        feeTaxRateBp: 1800,
        maxOrderPaise: 1000000,
      },
      checkout: {
        reservationTtlMinutes: 15,
        estimatedGatewayFeeBp: 200,
        estimatedCourierCostPaise: 8500,
        estimatedPackagingCostPaise: 2500,
      },
      returns: {
        defaultWindowDays: 7,
        categoryWindowDays: {
          clothing: 7,
          shoes: 7,
          watches: 7,
          perfumes: 7,
          other: 7,
        },
      },
    };

    const insertSettingSql = `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
    for (const [k, v] of Object.entries(defaultSettings)) {
      await tx.run(insertSettingSql, k, JSON.stringify(v));
    }

    // 2. Owner user + demo customer
    const ownerId = newId();
    await tx.run(
      `INSERT INTO users (id, google_sub, email, email_verified, name, role, status)
       VALUES (?, ?, ?, 1, ?, 'owner', 'active')`,
      ownerId,
      `seed-owner-${ownerId}`,
      ownerEmail,
      "Vidit (Owner)",
    );

    const customerId = newId();
    await tx.run(
      `INSERT INTO users (id, google_sub, email, email_verified, name, phone, role, status)
       VALUES (?, ?, ?, 1, ?, '+919876543210', 'customer', 'active')`,
      customerId,
      `seed-cust-${customerId}`,
      "asha.mehta@example.com",
      "Asha Mehta",
    );

    await tx.run(
      `INSERT INTO addresses (id, user_id, label, full_name, phone, line1, city, state_code, pincode, is_default)
       VALUES (?, ?, 'Home', 'Asha Mehta', '+919876543210', '14 Linking Road, Bandra West', 'Mumbai', '27', '400050', 1)`,
      newId(),
      customerId,
    );

    // 3. Expense categories (PRD §5.8)
    for (const cat of DEFAULT_EXPENSE_CATEGORIES) {
      await tx.run(
        `INSERT OR IGNORE INTO expense_categories (id, name, kind, is_active) VALUES (?, ?, ?, 1)`,
        newId(),
        cat.name,
        cat.kind,
      );
    }

    // 4. Categories (4 core families + Other)
    const catClothing = newId();
    const catShoes = newId();
    const catWatches = newId();
    const catPerfumes = newId();
    const catOther = newId();

    const insertCat = (
      id: string,
      name: string,
      slug: string,
      family: string,
      sortOrder: number,
      imageUrl: string,
      seoTitle: string,
      seoDescription: string,
    ) =>
      tx.run(
        `INSERT INTO categories (id, name, slug, family, sort_order, is_active, image_url, seo_title, seo_description)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        id,
        name,
        slug,
        family,
        sortOrder,
        imageUrl,
        seoTitle,
        seoDescription,
      );
    await insertCat(
      catClothing,
      "Clothing",
      "clothing",
      "clothing",
      1,
      "/api/v1/media/placeholder/clothing",
      "Clothing | Stylish World",
      "Tailored shirts, linen trousers, and everyday essentials.",
    );
    await insertCat(
      catShoes,
      "Shoes",
      "shoes",
      "shoes",
      2,
      "/api/v1/media/placeholder/shoes",
      "Shoes | Stylish World",
      "Handcrafted leather derbies, loafers, and minimal sneakers.",
    );
    await insertCat(
      catWatches,
      "Watches",
      "watches",
      "watches",
      3,
      "/api/v1/media/placeholder/watches",
      "Watches | Stylish World",
      "Precision quartz and automatic timepieces with sapphire crystal.",
    );
    await insertCat(
      catPerfumes,
      "Perfumes",
      "perfumes",
      "perfumes",
      4,
      "/api/v1/media/placeholder/perfumes",
      "Perfumes | Stylish World",
      "Small-batch Eau de Parfum and Extrait fragrances.",
    );
    await insertCat(
      catOther,
      "Accessories",
      "accessories",
      "other",
      5,
      "/api/v1/media/placeholder/other",
      "Accessories | Stylish World",
      "Leather goods, belts, and gift sets.",
    );

    // 5. Brands
    const bSw = newId();
    const bVero = newId();
    const bKrono = newId();
    const bAirlume = newId();
    const bAurelia = newId();
    const insertBrand = (id: string, name: string, slug: string) =>
      tx.run(
        `INSERT INTO brands (id, name, slug) VALUES (?, ?, ?)`,
        id,
        name,
        slug,
      );
    await insertBrand(bSw, "Stylish World Atelier", "stylish-world-atelier");
    await insertBrand(bVero, "Vero Cuoio", "vero-cuoio");
    await insertBrand(bKrono, "Krono Genève", "krono-geneve");
    await insertBrand(bAirlume, "Airlume Parfums", "airlume-parfums");
    await insertBrand(bAurelia, "Maison Aurelia", "maison-aurelia");

    // 6. Size Charts
    const scClothing = newId();
    const scShoes = newId();
    const insertSc = (
      id: string,
      slug: string,
      name: string,
      family: string,
      headersJson: string,
      rowsJson: string,
      howToMeasure: string,
    ) =>
      tx.run(
        `INSERT INTO size_charts (id, slug, name, family, headers_json, rows_json, how_to_measure)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id,
        slug,
        name,
        family,
        headersJson,
        rowsJson,
        howToMeasure,
      );
    await insertSc(
      scClothing,
      "mens-shirts",
      "Shirts Size Guide (Inches)",
      "clothing",
      JSON.stringify(["Size", "Chest", "Shoulder", "Length"]),
      JSON.stringify([
        ["S", "38", "17.0", "28.0"],
        ["M", "40", "17.5", "28.5"],
        ["L", "42", "18.2", "29.2"],
        ["XL", "44", "19.0", "30.0"],
      ]),
      "Measure flat across the chest 1 inch below the armhole and double the reading.",
    );
    await insertSc(
      scShoes,
      "mens-footwear",
      "Footwear Size Conversion",
      "shoes",
      JSON.stringify(["UK", "EU", "US", "Foot Length (cm)"]),
      JSON.stringify([
        ["7", "41", "8", "25.5"],
        ["8", "42", "9", "26.3"],
        ["9", "43", "10", "27.1"],
        ["10", "44", "11", "28.0"],
      ]),
      "Stand on paper with heel against a wall and measure to the longest toe.",
    );

    // 7. Helper to create product + variants + opening inventory
    const insertProduct = (...args: unknown[]) =>
      tx.run(
        `INSERT INTO products (
          id, category_id, brand_id, name, slug, short_description, description,
          attributes, option_names, hsn_code, tax_rate_bp, shipping_class,
          returnable, return_window_days, country_of_origin, warranty_months,
          status, tags, size_chart_id, seo_title, seo_description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
        ...args,
      );
    const insertImg = (
      id: string,
      productId: string,
      url: string,
      alt: string,
      sortOrder: number,
    ) =>
      tx.run(
        `INSERT INTO product_images (id, product_id, url, alt, width, height, sort_order)
         VALUES (?, ?, ?, ?, 800, 1000, ?)`,
        id,
        productId,
        url,
        alt,
        sortOrder,
      );

    const addVariantWithStock = async (
      productId: string,
      sku: string,
      optionValues: Record<string, string>,
      mrpPaise: number,
      pricePaise: number,
      costPaise: number | null,
      weightG: number,
      qty: number,
      lowStockThreshold = 3,
    ) => {
      const vid = newId();
      await tx.run(
        `INSERT INTO product_variants (
          id, product_id, sku, option_values, mrp_paise, price_paise, cost_paise, weight_g, low_stock_threshold, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        vid,
        productId,
        sku,
        JSON.stringify(optionValues),
        mrpPaise,
        pricePaise,
        costPaise,
        weightG,
        lowStockThreshold,
      );
      await tx.run(
        `INSERT INTO inventory_levels (variant_id, on_hand, reserved, avg_cost_paise) VALUES (?, ?, 0, ?)`,
        vid,
        qty,
        costPaise ?? 0,
      );
      if (qty > 0) {
        await tx.run(
          `INSERT INTO inventory_movements (id, variant_id, type, qty_delta, unit_cost_paise, ref_type, reason, actor_id)
           VALUES (?, ?, 'stock_in', ?, ?, 'seed', 'Opening stock', ?)`,
          newId(),
          vid,
          qty,
          costPaise,
          ownerId,
        );
      }
      return vid;
    };

    // Product 1: Clothing (includes 0-stock variant edge case)
    const pShirt = newId();
    await insertProduct(
      pShirt,
      catClothing,
      bSw,
      "Relaxed Linen Mandarin Shirt",
      "relaxed-linen-mandarin-shirt",
      "Breathable 100% European flax linen in a clean tailored drape.",
      "Woven from long-staple European linen and pre-washed for softness. Features a structured mandarin collar, mother-of-pearl buttons, and reinforced side gussets.",
      JSON.stringify({
        fit: "Relaxed Tailored",
        fabric: "100% European Flax Linen (165 GSM)",
        care: "Cold gentle wash, line dry in shade, warm steam iron",
        collection: "Essentials",
        modelDetails: "Model is 6ft 0in wearing size M",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6205",
      1200,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["new", "linen", "shirt"]),
      scClothing,
      "Relaxed Linen Mandarin Shirt | Stylish World",
      "Breathable 100% European linen shirt in Ivory and Charcoal.",
    );
    await insertImg(
      newId(),
      pShirt,
      "/api/v1/media/placeholder/shirt-1",
      "Linen shirt front view",
      0,
    );
    await insertImg(
      newId(),
      pShirt,
      "/api/v1/media/placeholder/shirt-2",
      "Linen shirt fabric detail",
      1,
    );
    await addVariantWithStock(
      pShirt,
      "SW-SHRT-IVY-M",
      { Size: "M", Colour: "Ivory" },
      349900,
      289900,
      115000,
      280,
      14,
    );
    await addVariantWithStock(
      pShirt,
      "SW-SHRT-IVY-L",
      { Size: "L", Colour: "Ivory" },
      349900,
      289900,
      115000,
      300,
      2,
    ); // Low stock!
    await addVariantWithStock(
      pShirt,
      "SW-SHRT-CHR-M",
      { Size: "M", Colour: "Charcoal" },
      349900,
      289900,
      115000,
      280,
      0,
    ); // Out-of-stock edge case!

    // Product 2: Shoes
    const pDerby = newId();
    await insertProduct(
      pDerby,
      catShoes,
      bVero,
      "Wholecut Calfskin Derby",
      "wholecut-calfskin-derby",
      "Blake-stitched full-grain leather derby on a stacked sole.",
      "Cut from a single piece of full-grain calfskin and hand-burnished for depth. Lined with vegetable-tanned leather for all-day breathability.",
      JSON.stringify({
        material: "Full-grain calfskin upper, leather lining",
        sole: "Blake-stitched leather with rubber forepart",
        closure: "Waxed cotton 4-eyelet lace",
        sizeSystemDefault: "UK",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6403",
      1800,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["bestseller", "leather", "formal"]),
      scShoes,
      "Wholecut Calfskin Derby | Stylish World",
      "Handcrafted leather derby shoes.",
    );
    await insertImg(
      newId(),
      pDerby,
      "/api/v1/media/placeholder/shoes-1",
      "Black leather derby 3/4 view",
      0,
    );
    await insertImg(
      newId(),
      pDerby,
      "/api/v1/media/placeholder/shoes-2",
      "Black leather derby side profile",
      1,
    );
    await addVariantWithStock(
      pDerby,
      "SW-SHOE-BLK-8",
      { Size: "8", Colour: "Black" },
      699900,
      549900,
      240000,
      950,
      8,
    );
    await addVariantWithStock(
      pDerby,
      "SW-SHOE-BLK-9",
      { Size: "9", Colour: "Black" },
      699900,
      549900,
      240000,
      980,
      1,
    ); // Low stock last unit!
    await addVariantWithStock(
      pDerby,
      "SW-SHOE-ESP-9",
      { Size: "9", Colour: "Espresso" },
      699900,
      549900,
      240000,
      980,
      6,
    );

    // Product 3: Watches (high value, warranty, fragile)
    const pWatch = newId();
    await insertProduct(
      pWatch,
      catWatches,
      bKrono,
      "Noir Minimal Automatic 39mm",
      "noir-minimal-automatic-39mm",
      "Japanese Miyota automatic movement under domed sapphire crystal.",
      "Designed with an understated matte-black dial, applied baton indices, and exhibition caseback. Individually serialized with a 24-month warranty.",
      JSON.stringify({
        movement: "Miyota 9039 Automatic (42h reserve)",
        caseSizeMm: "39 mm × 9.8 mm",
        dialColour: "Matte Noir",
        strapMaterial: "Italian Calf Leather / Milanese Mesh",
        waterResistance: "5 ATM (50 m)",
      }),
      JSON.stringify(["Strap"]),
      "9102",
      1800,
      "fragile",
      1,
      7,
      "Switzerland (Assembled)",
      24,
      JSON.stringify(["bestseller", "automatic", "watch"]),
      null,
      "Noir Minimal Automatic 39mm | Stylish World",
      "Sapphire crystal automatic timepiece with 24-month warranty.",
    );
    await insertImg(
      newId(),
      pWatch,
      "/api/v1/media/placeholder/watch-1",
      "Noir Minimal watch dial macro",
      0,
    );
    await insertImg(
      newId(),
      pWatch,
      "/api/v1/media/placeholder/watch-2",
      "Noir Minimal watch wrist shot",
      1,
    );
    await addVariantWithStock(
      pWatch,
      "SW-WTC-LTH-39",
      { Strap: "Black Leather" },
      1499900,
      1249900,
      620000,
      190,
      5,
    );
    await addVariantWithStock(
      pWatch,
      "SW-WTC-MSH-39",
      { Strap: "Steel Mesh" },
      1599900,
      1349900,
      660000,
      220,
      4,
    );

    // Product 4: Perfumes (restricted shipping class, sealed return note)
    const pPerfume = newId();
    await insertProduct(
      pPerfume,
      catPerfumes,
      bAirlume,
      "Cedar & Rain Eau de Parfum",
      "cedar-rain-eau-de-parfum",
      "Crisp bergamot and petrichor resting on dry Atlas cedarwood.",
      "Compounded at 22% parfum oil concentration and macerated for eight weeks. Returnable only if outer cellophane seal remains unopened.",
      JSON.stringify({
        concentration: "EDP",
        topNotes: ["Calabrian Bergamot", "Rain Accord", "Cardamom"],
        heartNotes: ["Violet Leaf", "Iris Root", "White Tea"],
        baseNotes: ["Atlas Cedar", "Vetiver", "Clean Musk"],
        longevity: "8–10 hours on skin",
        gender: "Unisex",
      }),
      JSON.stringify(["Volume"]),
      "3303",
      1800,
      "restricted", // Restricted shipping class edge case!
      1,
      7,
      "India",
      null,
      JSON.stringify(["new", "parfum", "unisex"]),
      null,
      "Cedar & Rain Eau de Parfum | Stylish World",
      "Unisex woody aquatic Eau de Parfum.",
    );
    await insertImg(
      newId(),
      pPerfume,
      "/api/v1/media/placeholder/perfume-1",
      "Cedar & Rain 100ml bottle",
      0,
    );
    await insertImg(
      newId(),
      pPerfume,
      "/api/v1/media/placeholder/perfume-2",
      "Cedar & Rain bottle with box",
      1,
    );
    await addVariantWithStock(
      pPerfume,
      "SW-PRF-CED-50",
      { Volume: "50 ml" },
      320000,
      275000,
      92000,
      310,
      12,
    );
    await addVariantWithStock(
      pPerfume,
      "SW-PRF-CED-100",
      { Volume: "100 ml" },
      480000,
      420000,
      138000,
      460,
      9,
    );

    // Product 5: Other / Accessory WITHOUT cost price (TRD §18 missing cost edge case!)
    const pBelt = newId();
    await insertProduct(
      pBelt,
      catOther,
      bVero,
      "Reversible Dress Leather Belt",
      "reversible-dress-leather-belt",
      "Black to espresso reversible full-grain belt with brushed buckle.",
      "Crafted from full-grain vegetable-tanned leather with a twist-lock brushed steel buckle.",
      JSON.stringify({ material: "Full-grain leather", width: "30 mm" }),
      JSON.stringify(["Size"]),
      "4203",
      1800,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["accessories", "leather"]),
      null,
      "Reversible Dress Leather Belt | Stylish World",
      "Reversible black and espresso leather dress belt.",
    );
    await insertImg(
      newId(),
      pBelt,
      "/api/v1/media/placeholder/belt-1",
      "Reversible leather belt",
      0,
    );
    await addVariantWithStock(
      pBelt,
      "SW-BLT-REV-34",
      { Size: "34" },
      219900,
      189900,
      null,
      240,
      10,
    ); // Missing cost price edge case!

    // Product 6: Clothing — Fine-Gauge Pima Knit Polo
    const pPolo = newId();
    await insertProduct(
      pPolo,
      catClothing,
      bSw,
      "Fine-Gauge Pima Knit Polo",
      "fine-gauge-pima-knit-polo",
      "Extra-long staple Pima cotton knit with open-placket collar.",
      "Knitted at 14-gauge tension from Peruvian Pima cotton yarns for an airy, silk-like handfeel. Tailored ribbed cuffs sit cleanly beneath light jackets.",
      JSON.stringify({
        fit: "Modern Regular",
        fabric: "100% Extra-Long Staple Pima Cotton",
        care: "Hand wash cold, dry flat on towel",
        collection: "Atelier Knitwear",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6105",
      1200,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["new", "bestseller", "knitwear"]),
      scClothing,
      "Fine-Gauge Pima Knit Polo | Stylish World",
      "Soft fine-gauge Pima cotton knit polo in Sage and Navy.",
    );
    await insertImg(
      newId(),
      pPolo,
      "/api/v1/media/placeholder/polo-1",
      "Sage Pima cotton knit polo",
      0,
    );
    const vPoloId = await addVariantWithStock(
      pPolo,
      "SW-POLO-SAG-M",
      { Size: "M", Colour: "Sage" },
      429900,
      369900,
      148000,
      310,
      16,
    );
    await addVariantWithStock(
      pPolo,
      "SW-POLO-SAG-L",
      { Size: "L", Colour: "Sage" },
      429900,
      369900,
      148000,
      330,
      9,
    );
    await addVariantWithStock(
      pPolo,
      "SW-POLO-NVY-M",
      { Size: "M", Colour: "Midnight Navy" },
      429900,
      369900,
      148000,
      310,
      11,
    );

    // Product 7: Clothing — Pleated Gurkha Linen Trousers
    const pTrousers = newId();
    await insertProduct(
      pTrousers,
      catClothing,
      bAurelia,
      "Pleated Gurkha Linen Trousers",
      "pleated-gurkha-linen-trousers",
      "Extended side-tab waistband trousers in crisp Belgian flax.",
      "Constructed with double forward pleats, horn waist buckles, and side adjusters that eliminate the need for a belt in humid weather.",
      JSON.stringify({
        fit: "Relaxed Tapered",
        fabric: "100% Belgian Flax Linen (225 GSM)",
        care: "Dry clean or cold delicate wash",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6203",
      1200,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["linen", "trousers"]),
      scClothing,
      "Pleated Gurkha Linen Trousers | Stylish World",
      "High-waist pleated European linen trousers.",
    );
    await insertImg(
      newId(),
      pTrousers,
      "/api/v1/media/placeholder/trousers-1",
      "Stone pleated linen trousers",
      0,
    );
    await addVariantWithStock(
      pTrousers,
      "SW-TRS-STN-30",
      { Size: "30", Colour: "Stone" },
      549900,
      469900,
      185000,
      410,
      10,
    );
    await addVariantWithStock(
      pTrousers,
      "SW-TRS-STN-32",
      { Size: "32", Colour: "Stone" },
      549900,
      469900,
      185000,
      430,
      14,
    );
    await addVariantWithStock(
      pTrousers,
      "SW-TRS-OLV-32",
      { Size: "32", Colour: "Olive" },
      549900,
      469900,
      185000,
      430,
      7,
    );

    // Product 8: Shoes — Unlined Suede Tassel Loafer
    const pLoafer = newId();
    await insertProduct(
      pLoafer,
      catShoes,
      bVero,
      "Unlined Suede Tassel Loafer",
      "unlined-suede-tassel-loafer",
      "Supple Charles F. Stead snuff suede crafted on an almond last.",
      "Hand-sewn apron stitching with flexible Sacchetto construction and closed-channel leather outsole for slipper-like comfort from day one.",
      JSON.stringify({
        material: "Water-repellent calf suede",
        sole: "Flexible Goodyear-welted leather sole",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6403",
      1800,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["new", "suede", "loafer"]),
      scShoes,
      "Unlined Suede Tassel Loafer | Stylish World",
      "Hand-sewn unlined snuff suede tassel loafers.",
    );
    await insertImg(
      newId(),
      pLoafer,
      "/api/v1/media/placeholder/loafer-1",
      "Unlined suede tassel loafer",
      0,
    );
    await addVariantWithStock(
      pLoafer,
      "SW-LOAF-ESP-8",
      { Size: "8", Colour: "Espresso Suede" },
      799900,
      649900,
      275000,
      820,
      6,
    );
    await addVariantWithStock(
      pLoafer,
      "SW-LOAF-ESP-9",
      { Size: "9", Colour: "Espresso Suede" },
      799900,
      649900,
      275000,
      850,
      5,
    );

    // Product 9: Shoes — Atelier Calfskin Minimal Sneaker
    const pSneaker = newId();
    await insertProduct(
      pSneaker,
      catShoes,
      bVero,
      "Atelier Calfskin Minimal Sneaker",
      "atelier-calfskin-minimal-sneaker",
      "Low-top Italian nappa court silhouette with suede heel tab.",
      "Side-stitched Margom cupsole married to drum-dyed calfskin uppers, vegetable-tanned footbed, and tonal waxed laces.",
      JSON.stringify({
        material: "Italian nappa calfskin + suede tab",
        sole: "Stitched natural rubber cupsole",
      }),
      JSON.stringify(["Size", "Colour"]),
      "6403",
      1800,
      "standard",
      1,
      7,
      "Portugal",
      null,
      JSON.stringify(["bestseller", "sneaker", "minimal"]),
      scShoes,
      "Atelier Calfskin Minimal Sneaker | Stylish World",
      "Low-top Italian calfskin court sneakers.",
    );
    await insertImg(
      newId(),
      pSneaker,
      "/api/v1/media/placeholder/sneaker-1",
      "Atelier minimal court sneaker",
      0,
    );
    await addVariantWithStock(
      pSneaker,
      "SW-SNK-CHK-8",
      { Size: "8", Colour: "Chalk & Sage" },
      649900,
      529900,
      215000,
      780,
      11,
    );
    await addVariantWithStock(
      pSneaker,
      "SW-SNK-CHK-9",
      { Size: "9", Colour: "Chalk & Sage" },
      649900,
      529900,
      215000,
      800,
      8,
    );

    // Product 10: Watches — Solstice Field Automatic 38mm
    const pFieldWatch = newId();
    await insertProduct(
      pFieldWatch,
      catWatches,
      bKrono,
      "Solstice Field Automatic 38mm",
      "solstice-field-automatic-38mm",
      "Textured linen dial with 100m water resistance and screw-down crown.",
      "Engineered for everyday exploration with Grade X1 Swiss Super-LumiNova markers, bead-blasted 316L steel case, and anti-reflective sapphire glass.",
      JSON.stringify({
        movement: "Sellita SW200-1 Automatic",
        caseSizeMm: "38 mm × 10.4 mm",
        waterResistance: "10 ATM (100 m)",
      }),
      JSON.stringify(["Strap"]),
      "9102",
      1800,
      "fragile",
      1,
      7,
      "Switzerland",
      24,
      JSON.stringify(["new", "automatic", "field-watch"]),
      null,
      "Solstice Field Automatic 38mm | Stylish World",
      "Swiss automatic field watch with linen dial and sapphire crystal.",
    );
    await insertImg(
      newId(),
      pFieldWatch,
      "/api/v1/media/placeholder/field-watch-1",
      "Solstice 38mm automatic field watch",
      0,
    );
    await addVariantWithStock(
      pFieldWatch,
      "SW-WTC-FLD-38",
      { Strap: "Olive Sailcloth" },
      1899900,
      1599900,
      780000,
      175,
      5,
    );

    // Product 11: Watches — Chrono Dual-Time Heritage 40mm
    const pChronoWatch = newId();
    await insertProduct(
      pChronoWatch,
      catWatches,
      bKrono,
      "Chrono Dual-Time Heritage 40mm",
      "chrono-dual-time-heritage-40mm",
      "Sunburst silver bi-compax chronograph with column-wheel feel.",
      "Brushed chamfered lugs paired with recessed chronograph registers, double-domed sapphire crystal, and quick-release Italian barolo calfskin strap.",
      JSON.stringify({
        movement: "Mecha-Quartz VK64 Precision Chronograph",
        caseSizeMm: "40 mm × 11.2 mm",
        waterResistance: "5 ATM (50 m)",
      }),
      JSON.stringify(["Strap"]),
      "9102",
      1800,
      "fragile",
      1,
      7,
      "Switzerland",
      24,
      JSON.stringify(["chronograph", "watch"]),
      null,
      "Chrono Dual-Time Heritage 40mm | Stylish World",
      "Heritage bi-compax chronograph watch with sapphire glass.",
    );
    await insertImg(
      newId(),
      pChronoWatch,
      "/api/v1/media/placeholder/chrono-watch-1",
      "Chrono Heritage 40mm silver dial",
      0,
    );
    await addVariantWithStock(
      pChronoWatch,
      "SW-WTC-CHR-40",
      { Strap: "Chestnut Calfskin" },
      1349900,
      1149900,
      540000,
      205,
      6,
    );

    // Product 12: Perfumes — Velvet Rose & Smoked Oud EDP
    const pOudPerfume = newId();
    await insertProduct(
      pOudPerfume,
      catPerfumes,
      bAirlume,
      "Velvet Rose & Smoked Oud EDP",
      "velvet-rose-smoked-oud-edp",
      "Saffron, Damask rose petal, and roasted Assam agarwood.",
      "Warm nocturnal composition blending pure Damask rose absolute with sustainably sourced smoked agarwood and benzoin resin. Returnable only sealed.",
      JSON.stringify({
        concentration: "EDP (25% Oil)",
        topNotes: ["Kashmiri Saffron", "Pink Pepper"],
        heartNotes: ["Damask Rose", "Incense"],
        baseNotes: ["Assam Oud", "Benzoin", "Ambergris"],
        longevity: "10–12 hours on skin",
      }),
      JSON.stringify(["Volume"]),
      "3303",
      1800,
      "restricted",
      1,
      7,
      "India",
      null,
      JSON.stringify(["bestseller", "oud", "parfum"]),
      null,
      "Velvet Rose & Smoked Oud EDP | Stylish World",
      "Intense Damask rose and Assam oud Eau de Parfum.",
    );
    await insertImg(
      newId(),
      pOudPerfume,
      "/api/v1/media/placeholder/oud-perfume-1",
      "Velvet Rose and Oud 100ml flacon",
      0,
    );
    const vOudId = await addVariantWithStock(
      pOudPerfume,
      "SW-PRF-OUD-50",
      { Volume: "50 ml" },
      390000,
      340000,
      115000,
      320,
      14,
    );
    await addVariantWithStock(
      pOudPerfume,
      "SW-PRF-OUD-100",
      { Volume: "100 ml" },
      560000,
      490000,
      162000,
      470,
      8,
    );

    // Product 13: Perfumes — Bergamot & White Vetiver EDP
    const pVetiverPerfume = newId();
    await insertProduct(
      pVetiverPerfume,
      catPerfumes,
      bAirlume,
      "Bergamot & White Vetiver EDP",
      "bergamot-white-vetiver-edp",
      "Sun-warmed Calabria bergamot lifted over Haitian vetiver roots.",
      "Crisp architectural citrus scent balanced with crushed neroli blossom, juniper berry, and crisp white oakmoss for warm Indian afternoons.",
      JSON.stringify({
        concentration: "EDP (20% Oil)",
        topNotes: ["Bergamot", "Neroli", "Juniper"],
        heartNotes: ["Cypress", "Green Tea"],
        baseNotes: ["White Vetiver", "Oakmoss"],
        longevity: "7–9 hours on skin",
      }),
      JSON.stringify(["Volume"]),
      "3303",
      1800,
      "restricted",
      1,
      7,
      "India",
      null,
      JSON.stringify(["new", "citrus", "parfum"]),
      null,
      "Bergamot & White Vetiver EDP | Stylish World",
      "Fresh citrus and vetiver Eau de Parfum.",
    );
    await insertImg(
      newId(),
      pVetiverPerfume,
      "/api/v1/media/placeholder/vetiver-perfume-1",
      "Bergamot & White Vetiver perfume bottle",
      0,
    );
    await addVariantWithStock(
      pVetiverPerfume,
      "SW-PRF-VET-50",
      { Volume: "50 ml" },
      310000,
      265000,
      88000,
      310,
      15,
    );
    await addVariantWithStock(
      pVetiverPerfume,
      "SW-PRF-VET-100",
      { Volume: "100 ml" },
      450000,
      395000,
      130000,
      450,
      10,
    );

    // Product 14: Accessories — Bifold Calfskin Cardholder
    const pWallet = newId();
    await insertProduct(
      pWallet,
      catOther,
      bAurelia,
      "Bifold Calfskin Cardholder",
      "bifold-calfskin-cardholder",
      "Slim 6-slot saddle-stitched vegetable-tanned cardholder.",
      "Skived razor-thin for front-pocket carry with waxed linen thread, hand-painted edge creasing, and folded note sleeve.",
      JSON.stringify({
        material: "Vegetable-tanned Box Calf",
        slots: "6 + note sleeve",
      }),
      JSON.stringify(["Colour"]),
      "4202",
      1800,
      "standard",
      1,
      7,
      "India",
      null,
      JSON.stringify(["accessories", "leather", "gift"]),
      null,
      "Bifold Calfskin Cardholder | Stylish World",
      "Slim vegetable-tanned leather cardholder.",
    );
    await insertImg(
      newId(),
      pWallet,
      "/api/v1/media/placeholder/wallet-1",
      "Bifold calfskin cardholder",
      0,
    );
    await addVariantWithStock(
      pWallet,
      "SW-WLT-EMR-OS",
      { Colour: "Forest Emerald" },
      249900,
      219900,
      82000,
      140,
      18,
    );
    await addVariantWithStock(
      pWallet,
      "SW-WLT-BLK-OS",
      { Colour: "Matte Black" },
      249900,
      219900,
      82000,
      140,
      14,
    );

    // Product 15: Accessories — Tortoiseshell Optical Sunglasses
    const pSunglasses = newId();
    await insertProduct(
      pSunglasses,
      catOther,
      bAurelia,
      "Tortoiseshell Optical Sunglasses",
      "tortoiseshell-optical-sunglasses",
      "Japanese cured acetate frame with polarized G15 crystal lenses.",
      "Constructed from hand-polished Takiron cellulose acetate with 5-barrel German titanium hinges and UV400 anti-reflective lenses.",
      JSON.stringify({
        frame: "8mm Cured Cellulose Acetate",
        lenses: "CR-39 Polarized UV400",
      }),
      JSON.stringify(["Frame"]),
      "9004",
      1800,
      "fragile",
      1,
      7,
      "Japan",
      12,
      JSON.stringify(["new", "eyewear", "accessories"]),
      null,
      "Tortoiseshell Optical Sunglasses | Stylish World",
      "Hand-polished Japanese acetate polarized sunglasses.",
    );
    await insertImg(
      newId(),
      pSunglasses,
      "/api/v1/media/placeholder/sunglasses-1",
      "Tortoiseshell sunglasses on stone",
      0,
    );
    await addVariantWithStock(
      pSunglasses,
      "SW-SUN-TRT-OS",
      { Frame: "Havana Tortoise / 50mm" },
      499900,
      429900,
      165000,
      190,
      9,
    );

    // Seed 1 historical delivered order (dated 2025-10-15 so current-day P&L tests remain untouched) & verified reviews
    const histOrderId = newId();
    const histPoloItemId = newId();
    const histOudItemId = newId();
    await tx.run(
      `INSERT INTO orders (
        id, order_no, user_id, channel, status, payment_method, payment_status,
        subtotal_paise, discount_paise, shipping_paise, cod_fee_paise, total_paise, tax_paise,
        cgst_paise, sgst_paise, igst_paise,
        customer_email, customer_phone, shipping_address, supply_state_code,
        invoice_no, invoice_date, placed_at, confirmed_at, shipped_at, delivered_at
      ) VALUES (?, 'SW-2025-000101', ?, 'web', 'delivered', 'online', 'paid',
        709900, 0, 0, 0, 709900, 91454, 0, 0, 91454,
        'asha.mehta@example.com', '+919876543210', ?, '27',
        'INV-2025-000101', '2025-10-15', '2025-10-15T10:00:00.000Z', '2025-10-15T10:02:00.000Z', '2025-10-16T09:00:00.000Z', '2025-10-18T14:30:00.000Z')`,
      histOrderId,
      customerId,
      JSON.stringify({
        fullName: "Asha Mehta",
        phone: "+919876543210",
        line1: "14 Linking Road, Bandra West",
        city: "Mumbai",
        stateCode: "27",
        pincode: "400050",
      }),
    );
    await tx.run(
      `INSERT INTO order_items (id, order_id, variant_id, sku, product_name, variant_title, image_url, qty, unit_price_paise, discount_paise, line_total_paise, unit_cost_paise, tax_rate_bp, tax_paise, hsn_code)
       VALUES (?, ?, ?, 'SW-POLO-SAG-M', 'Fine-Gauge Pima Knit Polo', 'Size: M, Colour: Sage', '/api/v1/media/placeholder/polo-1', 1, 369900, 0, 369900, 148000, 1200, 39632, '6105')`,
      histPoloItemId,
      histOrderId,
      vPoloId,
    );
    await tx.run(
      `INSERT INTO order_items (id, order_id, variant_id, sku, product_name, variant_title, image_url, qty, unit_price_paise, discount_paise, line_total_paise, unit_cost_paise, tax_rate_bp, tax_paise, hsn_code)
       VALUES (?, ?, ?, 'SW-PRF-OUD-50', 'Velvet Rose & Smoked Oud EDP', 'Volume: 50 ml', '/api/v1/media/placeholder/oud-perfume-1', 1, 340000, 0, 340000, 115000, 1800, 51864, '3303')`,
      histOudItemId,
      histOrderId,
      vOudId,
    );
    await tx.run(
      `INSERT INTO reviews (id, product_id, user_id, order_item_id, rating, title, body, status)
       VALUES (?, ?, ?, ?, 5, 'Exceptionally cool drape in Mumbai humidity', 'The 14-gauge Pima knit feels airy without losing collar structure under a linen blazer.', 'published')`,
      newId(),
      pPolo,
      customerId,
      histPoloItemId,
    );
    await tx.run(
      `INSERT INTO reviews (id, product_id, user_id, order_item_id, rating, title, body, status)
       VALUES (?, ?, ?, ?, 5, 'Refined oud without harshness', 'Smoked Assam oud softens beautifully into dry Damask rose around hour two. Lasts effortlessly till evening.', 'published')`,
      newId(),
      pOudPerfume,
      customerId,
      histOudItemId,
    );

    await tx.run(
      `INSERT INTO tasks (id, title, kind, status) VALUES (?, 'Review new season suede loafer sizing notes', 'manual', 'open')`,
      newId(),
    );
    await tx.run(
      `INSERT INTO tasks (id, title, kind, status) VALUES (?, 'Restock Wholecut Calfskin Derby UK 9 (last unit)', 'manual', 'open')`,
      newId(),
    );

    // 8. Coupons (active + expired edge case)
    const insertCoupon = (...args: unknown[]) =>
      tx.run(
        `INSERT INTO coupons (id, code, type, value, max_discount_paise, min_subtotal_paise, starts_at, ends_at, usage_limit, per_user_limit, scope, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
        ...args,
      );
    await insertCoupon(
      newId(),
      "WELCOME10",
      "percent",
      1000,
      150000,
      150000,
      null,
      null,
      500,
      1,
      1,
    );
    await insertCoupon(
      newId(),
      "FREESHIP",
      "free_shipping",
      0,
      null,
      99900,
      null,
      null,
      null,
      5,
      1,
    );
    await insertCoupon(
      newId(),
      "ATELIER15",
      "percent",
      1500,
      250000,
      499900,
      null,
      null,
      250,
      2,
      1,
    );
    await insertCoupon(
      newId(),
      "EXPIRED20",
      "percent",
      2000,
      100000,
      100000,
      "2025-01-01T00:00:00.000Z",
      "2025-12-31T23:59:59.000Z",
      100,
      1,
      1,
    );

    // 9. Pincodes & Shipping rules (includes COD-ineligible & restricted-ineligible edge cases)
    const insertPin = (...args: unknown[]) =>
      tx.run(
        `INSERT OR IGNORE INTO serviceable_pincodes (pincode, state_code, city, cod_allowed, restricted_allowed, eta_min_days, eta_max_days, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        ...args,
      );
    await insertPin("380009", "24", "Ahmedabad", 1, 1, 1, 2);
    await insertPin("400050", "27", "Mumbai", 1, 1, 2, 3);
    await insertPin("411001", "27", "Pune", 1, 1, 2, 3);
    await insertPin("110001", "07", "New Delhi", 1, 1, 2, 4);
    await insertPin("560001", "29", "Bengaluru", 1, 1, 2, 4);
    await insertPin("500001", "36", "Hyderabad", 1, 1, 2, 4);
    await insertPin("600001", "33", "Chennai", 1, 1, 2, 4);
    await insertPin("302001", "08", "Jaipur", 1, 1, 2, 4);
    await insertPin("395007", "24", "Surat", 1, 1, 1, 3);
    await insertPin("682001", "32", "Kochi", 1, 1, 3, 5);
    await insertPin("700001", "19", "Kolkata", 1, 1, 3, 5);
    await insertPin("795001", "14", "Imphal", 0, 0, 5, 8); // COD-ineligible & restricted-ineligible edge case!

    await tx.run(
      `INSERT INTO shipping_rules (id, name, shipping_class, flat_rate_paise, free_above_paise, is_active, sort_order)
       VALUES (?, 'Standard India Delivery', 'standard', 9900, 199900, 1, 1)`,
      newId(),
    );
    await tx.run(
      `INSERT INTO shipping_rules (id, name, shipping_class, flat_rate_paise, free_above_paise, is_active, sort_order)
       VALUES (?, 'Fragile Insured Courier (Watches & Eyewear)', 'fragile', 14900, 499900, 1, 2)`,
      newId(),
    );
    await tx.run(
      `INSERT INTO shipping_rules (id, name, shipping_class, flat_rate_paise, free_above_paise, is_active, sort_order)
       VALUES (?, 'Surface Essential Courier (Perfumes)', 'restricted', 12900, 299900, 1, 3)`,
      newId(),
    );

    // 10. CMS Blocks & Static Pages
    const insertBlock = (...args: unknown[]) =>
      tx.run(
        `INSERT INTO cms_blocks (id, placement, type, payload, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
        ...args,
      );
    await insertBlock(
      newId(),
      "announcement_bar",
      "announcement",
      JSON.stringify({
        text: "Free delivery across India on orders above ₹1,999",
        href: "/c/clothing",
      }),
      1,
    );
    await insertBlock(
      newId(),
      "home_quartet",
      "quartet",
      JSON.stringify({
        items: [
          {
            title: "Clothing",
            linkLabel: "Shop clothing",
            href: "/c/clothing",
            image: "/api/v1/media/placeholder/clothing",
          },
          {
            title: "Shoes",
            linkLabel: "Shop shoes",
            href: "/c/shoes",
            image: "/api/v1/media/placeholder/shoes",
          },
          {
            title: "Watches",
            linkLabel: "Shop watches",
            href: "/c/watches",
            image: "/api/v1/media/placeholder/watches",
          },
          {
            title: "Perfumes",
            linkLabel: "Shop perfumes",
            href: "/c/perfumes",
            image: "/api/v1/media/placeholder/perfumes",
          },
        ],
      }),
      1,
    );
    await insertBlock(
      newId(),
      "home_editorial",
      "editorial_split",
      JSON.stringify({
        headline: "Objects chosen for quiet permanence",
        body: "From European flax linen and Blake-stitched calfskin to small-batch perfumery, every piece is curated to age with grace.",
        linkLabel: "Our story",
        href: "/about",
        image: "/api/v1/media/placeholder/editorial",
      }),
      2,
    );
    await insertBlock(
      newId(),
      "home_trust",
      "trust_strip",
      JSON.stringify({
        items: [
          { icon: "shield-check", label: "Genuine products" },
          { icon: "rotate-ccw", label: "Easy 7-day returns" },
          { icon: "lock", label: "Secure payments" },
          { icon: "truck", label: "Delivery across India" },
        ],
      }),
      3,
    );

    const staticPages = [
      [
        "about",
        "About Stylish World",
        "Stylish World brings together clothing, footwear, timepieces, and perfumery designed with quiet confidence for modern Indian wardrobes.",
      ],
      [
        "contact",
        "Contact Us",
        "Email us at support@thestylishworld.in or reach our studio on CG Road, Ahmedabad, Monday to Saturday, 10:00 AM – 6:30 PM IST.",
      ],
      [
        "faq",
        "Frequently Asked Questions",
        "Orders ship within 24 hours from Ahmedabad. Prepaid orders enjoy zero convenience fees; Cash on Delivery is available on eligible PIN codes up to ₹10,000.",
      ],
      [
        "shipping-policy",
        "Shipping Policy",
        "Standard shipping is ₹99 and free on orders above ₹1,999. Perfumes carry a restricted shipping classification and ship via surface courier to eligible PIN codes.",
      ],
      [
        "returns-policy",
        "Returns & Exchanges Policy",
        "Unworn clothing, shoes, and watches with original tags and packaging may be returned or exchanged within 7 days of delivery. Perfumes are returnable only while factory-sealed.",
      ],
      [
        "privacy",
        "Privacy Policy",
        "We collect only the personal data required to fulfil your orders and comply with the Digital Personal Data Protection Act, 2023. We never store card numbers.",
      ],
      [
        "terms",
        "Terms of Service",
        "All prices on Stylish World are stated in Indian Rupees (INR) inclusive of applicable GST.",
      ],
    ] as const;
    for (const [slug, title, body] of staticPages) {
      await tx.run(
        `INSERT OR IGNORE INTO pages (id, slug, title, body, is_published) VALUES (?, ?, ?, ?, 1)`,
        newId(),
        slug,
        title,
        body,
      );
    }

    // 11. Rebuild FTS5 index
    await rebuildSearchIndex(tx);
  });
}
