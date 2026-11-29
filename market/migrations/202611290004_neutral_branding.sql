UPDATE companies SET name = 'АгроУрожай' WHERE name = 'Балтийский урожай' AND NOT EXISTS (SELECT 1 FROM companies WHERE name = 'АгроУрожай');
UPDATE companies SET name = 'Золотая бакалея' WHERE name = 'Янтарная бакалея' AND NOT EXISTS (SELECT 1 FROM companies WHERE name = 'Золотая бакалея');
UPDATE companies SET name = 'Городская кухня' WHERE name = 'Кухня Балтики' AND NOT EXISTS (SELECT 1 FROM companies WHERE name = 'Городская кухня');
UPDATE companies SET name = 'Отель «Дюна»' WHERE name = 'Ресторан Дюна' AND NOT EXISTS (SELECT 1 FROM companies WHERE name = 'Отель «Дюна»');

UPDATE companies SET description = 'Свежие овощи, зелень и фрукты для ресторанов и отелей' WHERE name = 'АгроУрожай' AND description = '';
UPDATE companies SET description = 'Молочная продукция, сливки, сыры и масло для профессиональной кухни' WHERE name = 'Сырная мануфактура' AND description = '';
UPDATE companies SET description = 'Охлаждённая и замороженная рыба, морепродукты для HoReCa' WHERE name = 'Рыбный двор' AND description = '';
UPDATE companies SET description = 'Фермерские овощи, корнеплоды и сезонные фрукты оптом' WHERE name = 'Зелёная ферма' AND description = '';
UPDATE companies SET description = 'Свежая выпечка, ремесленный хлеб и кондитерские полуфабрикаты' WHERE name = 'Хлебная артель' AND description = '';
UPDATE companies SET description = 'Крупы, мука, паста, масла и базовая бакалея для общепита' WHERE name = 'Золотая бакалея' AND description = '';
UPDATE companies SET description = 'Охлаждённое мясо, птица и полуфабрикаты для горячего цеха' WHERE name = 'Мясной ряд' AND description = '';
UPDATE companies SET description = 'Зерновой кофе, чай, сиропы и прохладительные напитки оптом' WHERE name = 'Кофейный склад' AND description = '';
