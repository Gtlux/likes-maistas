-- Demonstraciniai pasiūlymai pristatymui (tas pats, ką daro `npm run db:demo-offers`), skirta Supabase SQL Editor.
-- Kiekvienam patvirtintam restoranui su išmokų sąskaita ir aktyvia paskyra – po 3 pasiūlymus pagal įstaigos tipą
-- šiandienai ir rytojui, atsiėmimas 18:00–21:00 Vilniaus laiku (DB saugoma UTC). Pakartotinai paleidus dublikatų nėra.
-- Laiką ar dienas galima pakeisti `nustatymai` dalyje.
WITH nustatymai AS (
  SELECT time '18:00' AS nuo, time '21:00' AS iki, ARRAY[0, 1] AS dienos
),
laikai AS (
  SELECT
    ((((now() AT TIME ZONE 'Europe/Vilnius')::date + d) + n.nuo) AT TIME ZONE 'Europe/Vilnius') AT TIME ZONE 'UTC' AS pradzia,
    ((((now() AT TIME ZONE 'Europe/Vilnius')::date + d) + n.iki) AT TIME ZONE 'Europe/Vilnius') AT TIME ZONE 'UTC' AS pabaiga
  FROM nustatymai n, unnest(n.dienos) AS d
),
pasiulymai (tipas, pavadinimas, aprasymas, nuotrauka, alergenai, kiekis, pradine, nuolaida) AS (
  VALUES
    ('kepykla', 'Kepinių rinkinys', 'Šiandien iškepti bandelės ir batonas. Dėžutėje – apie 1 kg kepinių.', 'kepiniai', 'GLUTEN,MILK,EGGS', 6, 9.00, 3.50),
    ('kepykla', 'Obuolių pyrago gabaliukai', 'Keturi naminio obuolių pyrago gabaliukai.', 'pyragas', 'GLUTEN,MILK,EGGS', 4, 8.00, 3.00),
    ('kepykla', 'Šokoladiniai keksiukai', 'Trys šokoladiniai keksiukai, iškepti šiandien ryte.', 'keksiukai', 'GLUTEN,MILK,EGGS', 5, 6.00, 2.50),
    ('kavinė', 'Sumuštinių rinkinys', 'Du sumuštiniai su sūriu, kumpiu ir daržovėmis.', 'sumustiniai', 'GLUTEN,MILK', 5, 7.00, 2.80),
    ('kavinė', 'Salotų dėžutė', 'Šviežios salotos su pomidorais ir fetos sūriu.', 'salotos', 'MILK', 4, 6.50, 2.50),
    ('kavinė', 'Šokoladiniai keksiukai', 'Trys šokoladiniai keksiukai, iškepti šiandien ryte.', 'keksiukai', 'GLUTEN,MILK,EGGS', 5, 6.00, 2.50),
    ('restoranas', 'Dienos sriuba', 'Moliūgų sriuba (0,5 l) su skrebučiais.', 'sriuba', 'GLUTEN,MILK', 6, 5.00, 2.00),
    ('restoranas', 'Salotų dėžutė', 'Šviežios salotos su pomidorais ir fetos sūriu.', 'salotos', 'MILK', 4, 6.50, 2.50),
    ('restoranas', 'Sumuštinių rinkinys', 'Du sumuštiniai su sūriu, kumpiu ir daržovėmis.', 'sumustiniai', 'GLUTEN,MILK', 5, 7.00, 2.80),
    ('parduotuvė', 'Kepinių rinkinys', 'Šiandien iškepti bandelės ir batonas. Dėžutėje – apie 1 kg kepinių.', 'kepiniai', 'GLUTEN,MILK,EGGS', 6, 9.00, 3.50),
    ('parduotuvė', 'Sumuštinių rinkinys', 'Du sumuštiniai su sūriu, kumpiu ir daržovėmis.', 'sumustiniai', 'GLUTEN,MILK', 5, 7.00, 2.80),
    ('parduotuvė', 'Salotų dėžutė', 'Šviežios salotos su pomidorais ir fetos sūriu.', 'salotos', 'MILK', 4, 6.50, 2.50)
),
restoranai AS (
  SELECT r.id, r."tipas"::text AS tipas
  FROM "restoranas" r
  WHERE r."reg_būsena" = 'patvirtintas'
    AND r."išmokų_sąskaita" IS NOT NULL
    AND EXISTS (SELECT 1 FROM "vartotojas" v WHERE v."restorano_id" = r.id AND v."būsena" = 'aktyvi')
)
INSERT INTO "pasiūlymas" (
  "restorano_id", "pavadinimas", "aprašymas", "nuotraukos_url", "alergenai", "kiekis", "likęs_kiekis",
  "pradinė_kaina", "nuolaidos_kaina", "atsiėmimo_pradžia", "atsiėmimo_pabaiga", "atnaujinta"
)
SELECT r.id, p.pavadinimas, p.aprasymas, '/demo/' || p.nuotrauka || '.webp', p.alergenai, p.kiekis, p.kiekis,
       p.pradine, p.nuolaida, l.pradzia, l.pabaiga, now() AT TIME ZONE 'UTC'
FROM restoranai r
JOIN pasiulymai p ON p.tipas = r.tipas
CROSS JOIN laikai l
WHERE l.pabaiga > now() AT TIME ZONE 'UTC'
  AND NOT EXISTS (
    SELECT 1 FROM "pasiūlymas" o
    WHERE o."restorano_id" = r.id AND o."pavadinimas" = p.pavadinimas AND o."atsiėmimo_pradžia" = l.pradzia
  )
RETURNING "id", "restorano_id", "pavadinimas", "atsiėmimo_pradžia";
