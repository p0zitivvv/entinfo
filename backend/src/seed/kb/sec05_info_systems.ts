import type { KbLessonTopic, KbSectionDef } from './types.js';

export const SEC05_DEF: KbSectionDef = {
  slug: 'information-systems',
  specCode: '05',
  titleRu: '05. ИНФОРМАЦИОННЫЕ ПРОЦЕССЫ И СИСТЕМЫ',
  titleKk: '05. АҚПАРАТТЫҚ ПРОЦЕСТЕР ЖӘНЕ ЖҮЙЕЛЕР',
  desc: 'Реляционные базы данных и нормализация, SQL-запросы, современные IT-технологии (AI/ML, Big Data, Cloud, IoT, Blockchain, VR/AR), IT Startup и 3D-моделирование (Blender).',
  weight: 20,
  orderIndex: 5,
};

export const SEC05_TOPICS: KbLessonTopic[] = [
  {
    sectionSlug: 'information-systems',
    topicCode: '09',
    slug: 'relational-databases',
    titleRu: '09. Реляционная база данных',
    titleKk: '09. Реляциялық дерекқор',
    summaryRu:
      'БД и СУБД, таблицы, строки/записи, столбцы/поля, типы данных, первичный и внешний ключи, связи 1:1, 1:N, M:N, целостность и нормализация (1NF, 2NF, 3NF).',
    difficulty: 'medium',
    orderIndex: 1,
    estimatedMinutes: 30,
    subtopics: [
      'База данных, СУБД и реляционная модель',
      'Таблицы, поля (столбцы), записи (строки) и типы данных',
      'Первичный (PRIMARY KEY) и внешний (FOREIGN KEY) ключи',
      'Связи между таблицами (1:1, 1:N, M:N)',
      'Схема БД, целостность данных и нормализация (1NF, 2NF, 3NF)',
      'Достоинства и недостатки реляционных БД',
    ],
    objectives: [
      'Различать запись (строку) и поле (столбец), первичный и внешний ключ.',
      'Проектировать связи 1:1, 1:N и M:N (через промежуточную таблицу).',
      'Объяснять суть первой, второй и третьей нормальных форм.',
    ],
    prerequisites: ['Представление о табличной организации данных.'],
    introduction:
      'Практически любой сайт, банк или приложение хранит данные в базе данных. Реляционная модель — главный стандарт уже более 50 лет и обязательный раздел ЕНТ.',
    simpleExplanation:
      '**База данных (БД)** — организованное хранилище данных. **СУБД** (PostgreSQL, MySQL, SQLite, Oracle, MS Access) — программа, которая управляет этой базой.\n\n' +
      '**Элементы таблицы:** *Запись (строка)* — один объект (например, один ученик). *Поле (столбец)* — свойство (имя, класс, дата рождения). У каждого поля задан тип данных (`INT`, `TEXT/VARCHAR`, `DATE`, `BOOLEAN`, `DECIMAL`).\n\n' +
      '**Ключи:**\n' +
      '- **PRIMARY KEY (первичный ключ)** — уникальный идентификатор строки, не может повторяться и быть `NULL`.\n' +
      '- **FOREIGN KEY (внешний ключ)** — ссылка на первичный ключ *другой* таблицы для создания связи и обеспечения ссылочной целостности.\n\n' +
      '**Типы связей:**\n' +
      '- **1:1 (один к одному)** — человек ↔ паспорт.\n' +
      '- **1:N (один ко многим)** — класс → много учеников (внешний ключ ставится на стороне «многие»).\n' +
      '- **M:N (многие ко многим)** — ученики ↔ кружки (реализуется через **промежуточную таблицу-связку**).\n\n' +
      '**Нормализация (устранение дублирования и аномалий):**\n' +
      '- **1NF:** в каждой ячейке только одно атомарное значение (нет списков в ячейке).\n' +
      '- **2NF:** таблица в 1NF + каждый неключевой столбец зависит от *всего* составного ключа, а не от его части.\n' +
      '- **3NF:** таблица в 2NF + нет транзитивных зависимостей (неключевое поле не зависит от другого неключевого поля).',
    keyConcepts: [
      { term: 'СУБД', definition: 'Система управления базами данных — ПО для создания, хранения, защиты и запроса данных.' },
      { term: 'Первичный ключ (PK)', definition: 'Уникальный и непустой идентификатор каждой записи таблицы.' },
      { term: 'Внешний ключ (FK)', definition: 'Поле, ссылающееся на первичный ключ другой таблицы для связи и целостности.' },
      { term: 'Нормализация (1NF–3NF)', definition: 'Пошаговое приведение схемы БД к виду без избыточного дублирования данных.' },
    ],
    formulas: [],
    visuals: [
      {
        type: 'mermaid',
        title: 'ER-диаграмма связей 1:N и M:N',
        content: `erDiagram
  CLASSES ||--o{ STUDENTS : "1:N"
  STUDENTS ||--o{ ENROLLMENTS : "M:N"
  CLUBS ||--o{ ENROLLMENTS : "M:N"
  CLASSES {
    int id PK
    string title
  }
  STUDENTS {
    int id PK
    string full_name
    int class_id FK
  }
  CLUBS {
    int id PK
    string name
  }
  ENROLLMENTS {
    int student_id FK
    int club_id FK
  }`,
      },
      {
        type: 'table',
        title: 'Плюсы и минусы реляционных БД',
        content: JSON.stringify({
          headers: ['Достоинства', 'Ограничения'],
          rows: [
            ['Строгая целостность и транзакции (ACID)', 'Сложнее горизонтальное масштабирование'],
            ['Универсальный язык SQL', 'Жёсткая схема для неструктурированных данных'],
            ['Отсутствие дублирования при нормализации', 'Тяжёлые JOIN на огромных объёмах'],
          ],
        }),
      },
    ],
    examples: [
      { title: 'Пример 1: Приведение к 1NF', steps: ['Плохо: поле `phones = "+7701..., +7702..."` в одной ячейке.', 'Хорошо: вынести телефоны в отдельную таблицу `user_phones` (по одной записи на номер).'] },
    ],
    practicalCases: [
      { title: 'Интернет-магазин', scenario: 'Один заказ содержит много товаров, и один товар бывает в разных заказах.', solution: 'Связь M:N между `orders` и `products` реализуется промежуточной таблицей `order_items(order_id, product_id, qty, price)`.' },
    ],
    interestingFacts: ['Эдгар Кодд из IBM сформулировал реляционную модель в 1970 году — она стала основой большинства корпоративных систем мира.'],
    commonMistakes: [
      { mistake: 'Путать запись (строку) и поле (столбец).', how_to_avoid: 'Запись = горизонтальная строка, Поле = вертикальный столбец.' },
      { mistake: 'Пытаться сделать связь M:N без промежуточной таблицы.', how_to_avoid: 'В реляционной БД связь «многие ко многим» всегда требует третьей таблицы-связки.' },
    ],
    entWalkthroughs: [
      { task: 'Какое требование обязательно для первичного ключа?', solution: 'Уникальность и отсутствие пустых значений (NOT NULL).', answer: 'Уникальность каждой записи и запрет NULL.' },
    ],
    practiceTasks: [
      { level: 'Начальный', task: 'Подберите тип данных для полей: `age`, `full_name`, `birth_date`, `is_active`, `price`.', hint: 'INT, VARCHAR, DATE, BOOLEAN, DECIMAL.' },
      { level: 'Средний', task: 'Нарисуйте схему связи «Автор — Книга» (у книги бывает несколько авторов).', hint: 'M:N через таблицу `book_authors`.' },
      { level: 'Продвинутый', task: 'Объясните, почему таблица `students(id, name, city_id, city_name)` нарушает 3NF.', hint: '`city_name` зависит от `city_id`, а не напрямую от `id`.' },
    ],
    summary: 'БД хранит данные, СУБД управляет ими. Строка = запись, столбец = поле. PK уникален, FK связывает таблицы. Связи: 1:1, 1:N, M:N (через таблицу-связку). Нормализация 1NF → 2NF → 3NF убирает дублирование.',
    sources: [
      { title: 'ENT Educon, Книга 2 (2023)', group: 'B', pageRange: 'стр. 46–53', notes: 'Реляционная БД, строка, запись, первичный ключ, типы данных, многотабличная БД' },
      { title: 'PostgreSQL Official Documentation — Tutorial', group: 'C', url: 'https://www.postgresql.org/docs/current/tutorial.html', notes: 'Ключи, связи и ограничения целостности' },
    ],
    questions: [
      {
        type: 'single',
        difficulty: 'basic',
        prompt: 'Как реализуется связь «многие ко многим» (M:N) в реляционной базе данных?',
        explanation: 'Создаётся промежуточная таблица-связка с внешними ключами обеих таблиц.',
        options: [
          { label: 'A', text: 'Через промежуточную таблицу-связку', isCorrect: true },
          { label: 'B', text: 'Перечислением ID через запятую в одном поле', isCorrect: false, whyWrong: 'Это нарушает первую нормальную форму (1NF).' },
          { label: 'C', text: 'Удалением первичного ключа', isCorrect: false, whyWrong: 'Таблица без PK теряет целостность.' },
          { label: 'D', text: 'Дублированием всей таблицы', isCorrect: false, whyWrong: 'Это ведёт к аномалиям обновления.' },
        ],
      },
      {
        type: 'single',
        difficulty: 'medium',
        prompt: 'Какая нормальная форма требует отсутствия нескольких значений (списков) в одной ячейке?',
        explanation: 'Первая нормальная форма (1NF) требует атомарности каждого значения в ячейке.',
        options: [
          { label: 'A', text: '1NF (первая нормальная форма)', isCorrect: true },
          { label: 'B', text: '2NF', isCorrect: false, whyWrong: '2NF устраняет частичную зависимость от составного ключа.' },
          { label: 'C', text: '3NF', isCorrect: false, whyWrong: '3NF устраняет транзитивные зависимости.' },
          { label: 'D', text: 'SQL', isCorrect: false, whyWrong: 'SQL — язык запросов.' },
        ],
      },
    ],
  },
  {
    sectionSlug: 'information-systems',
    topicCode: '10',
    slug: 'database-design-and-sql',
    titleRu: '10. Разработка базы данных. Структурированные запросы',
    titleKk: '10. Дерекқорды жобалау және SQL сұраныстары',
    summaryRu:
      'Этапы проектирования БД, CREATE TABLE, INSERT, SELECT, WHERE, ORDER BY, UPDATE, DELETE, DISTINCT, LIKE, BETWEEN, IN, IS NULL, агрегаты, GROUP BY, HAVING, JOIN и подзапросы.',
    difficulty: 'hard',
    orderIndex: 2,
    estimatedMinutes: 40,
    subtopics: [
      'Этапы проектирования БД',
      'DDL/DML: CREATE TABLE, INSERT, UPDATE, DELETE',
      'Выборка: SELECT, DISTINCT, WHERE, ORDER BY',
      'Условия: AND/OR/NOT, LIKE, BETWEEN, IN, IS NULL',
      'Агрегатные функции (COUNT, SUM, AVG, MIN, MAX), GROUP BY и HAVING',
      'Соединения INNER JOIN, LEFT JOIN и подзапросы',
      'Практические задачи и анализ SQL',
    ],
    objectives: [
      'Писать корректные запросы CREATE TABLE, INSERT, SELECT, UPDATE и DELETE.',
      'Использовать WHERE, LIKE, BETWEEN, IN, IS NULL, GROUP BY и HAVING.',
      'Объединять таблицы через INNER JOIN и LEFT JOIN и читать подзапросы.',
    ],
    prerequisites: ['Тема 09: Реляционная база данных (таблицы, PK/FK).'],
    introduction:
      'SQL (Structured Query Language) — универсальный язык работы почти со всеми реляционными СУБД. На ЕНТ нужно уметь читать готовый SQL-запрос и определять, какие строки и значения он вернёт.',
    simpleExplanation:
      '**Этапы проектирования БД:** анализ требований → концептуальная ER-модель → логическая схема (таблицы, типы, PK/FK, нормализация) → физическая реализация в СУБД (`CREATE TABLE`).\n\n' +
      '**Порядок написания SELECT:** `SELECT` → `FROM` → `JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `ORDER BY`.\n\n' +
      '**Ключевые операторы фильтрации:**\n' +
      '- `DISTINCT` — убирает дубликаты.\n' +
      '- `BETWEEN 90 AND 120` — диапазон **включительно**.\n' +
      "- `IN ('11A', '11B')` — попадание в список.\n" +
      "- `LIKE 'А%'` — поиск по шаблону (`%` — любое число символов, `_` — ровно 1 символ).\n" +
      '- `IS NULL` / `IS NOT NULL` — проверка пустого значения (никогда не пишите `= NULL`!).\n\n' +
      '**Агрегаты и группировка:** `COUNT(*)`, `SUM()`, `AVG()`, `MIN()`, `MAX()`. `WHERE` фильтрует *строки до группировки*, а `HAVING` фильтрует *готовые группы после `GROUP BY`*!\n\n' +
      '**JOIN:** `INNER JOIN` возвращает только совпавшие пары строк из обеих таблиц. `LEFT JOIN` возвращает *все* строки левой таблицы + совпадения из правой (или `NULL`, если пары нет).',
    keyConcepts: [
      { term: 'WHERE vs HAVING', definition: 'WHERE фильтрует отдельные строки до группировки; HAVING фильтрует группы после GROUP BY.' },
      { term: 'INNER JOIN vs LEFT JOIN', definition: 'INNER берёт только совпадения; LEFT сохраняет все строки левой таблицы.' },
      { term: 'LIKE (% и _)', definition: 'Шаблонный поиск строк: % заменяет 0+ символов, _ заменяет ровно 1 символ.' },
      { term: 'Подзапрос', definition: 'Вложенный SELECT внутри другого запроса (например, в WHERE или FROM).' },
    ],
    formulas: [],
    visuals: [
      {
        type: 'code',
        title: 'Полный набор основных SQL-конструкций',
        content: `CREATE TABLE students (
  id INT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  class_name VARCHAR(10),
  score INT
);

INSERT INTO students (id, name, class_name, score)
VALUES (1, 'Амина', '11A', 124), (2, 'Данияр', '11B', 112);

SELECT class_name, COUNT(*) AS cnt, AVG(score) AS avg_score
FROM students
WHERE score BETWEEN 90 AND 140 AND name LIKE 'А%'
GROUP BY class_name
HAVING COUNT(*) >= 1
ORDER BY avg_score DESC;

SELECT s.name, c.title
FROM students s
LEFT JOIN clubs c ON c.id = s.id;`,
      },
      {
        type: 'table',
        title: 'Ключевые операторы SQL',
        content: JSON.stringify({
          headers: ['Команда / оператор', 'Назначение'],
          rows: [
            ['CREATE TABLE', 'Создание структуры таблицы и ключей'],
            ['INSERT / UPDATE / DELETE', 'Добавление, изменение, удаление записей'],
            ['WHERE / HAVING', 'Фильтрация строк / фильтрация групп'],
            ['COUNT, SUM, AVG, MIN, MAX', 'Агрегатные вычисления по группе'],
            ['INNER JOIN / LEFT JOIN', 'Объединение связанных таблиц'],
          ],
        }),
      },
    ],
    examples: [
      { title: 'Пример 1: Средний балл выше 100 по классам', steps: ['`SELECT class_name, AVG(score) FROM students GROUP BY class_name HAVING AVG(score) > 100;`', 'Условие на агрегат `AVG(score)` обязательно пишется в `HAVING`, а не в `WHERE`.'] },
      { title: 'Пример 2: Подзапрос', steps: ['`SELECT name FROM students WHERE score > (SELECT AVG(score) FROM students);`', 'Внутренний запрос сначала считает общий средний балл, внешний — отбирает тех, кто выше.'] },
    ],
    practicalCases: [
      { title: 'Опасный UPDATE/DELETE', scenario: 'Разработчик забыл указать `WHERE` в `DELETE FROM users;`.', solution: 'Удалятся ВСЕ строки таблицы! Перед изменением проверяйте условие через `SELECT`.' },
    ],
    interestingFacts: ['SQL был разработан в IBM в 1970-х годах и первоначально назывался SEQUEL (Structured English Query Language).'],
    commonMistakes: [
      { mistake: 'Писать `WHERE score = NULL` вместо `WHERE score IS NULL`.', how_to_avoid: 'Любое сравнение с `NULL` через `=` даёт UNKNOWN — используйте только `IS NULL` / `IS NOT NULL`.' },
      { mistake: 'Ставить `COUNT(*)` или `AVG()` внутрь `WHERE`.', how_to_avoid: 'Агрегатные функции фильтруются в `HAVING`.' },
    ],
    entWalkthroughs: [
      { task: 'Какой шаблон LIKE найдёт все города на букву «А»?', solution: '`%` обозначает любое количество следующих символов.', answer: "`LIKE 'А%'`" },
    ],
    practiceTasks: [
      { level: 'Начальный', task: 'Напишите запрос для вывода всех уникальных классов из таблицы `students`.', hint: 'Используйте `SELECT DISTINCT class_name`.' },
      { level: 'Средний', task: 'Посчитайте количество учеников и средний балл в каждом классе с фильтром `AVG(score) >= 100`.', hint: '`GROUP BY` + `HAVING`.' },
      { level: 'Продвинутый', task: 'Выведите имена всех учеников и названия их кружков, включая учеников без кружков.', hint: 'Используйте `LEFT JOIN`.' },
    ],
    summary: 'DDL: CREATE TABLE. DML: INSERT, SELECT, UPDATE, DELETE. WHERE — до GROUP BY, HAVING — после. IS NULL (не = NULL). LEFT JOIN сохраняет все записи левой таблицы.',
    sources: [
      { title: 'ENT Educon, Книга 2 (2023)', group: 'B', pageRange: 'стр. 54–70', notes: 'SQL-запросы, формы, отчёты, связь с веб-страницей' },
      { title: 'SQLite Official Docs — Query Language Understood by SQLite', group: 'C', url: 'https://www.sqlite.org/lang_select.html', notes: 'Синтаксис SELECT, JOIN, GROUP BY, HAVING и подзапросов' },
    ],
    questions: [
      {
        type: 'single',
        difficulty: 'medium',
        prompt: 'Какой оператор SQL правильно проверяет, что значение поля `email` не заполнено (пусто)?',
        explanation: 'Для проверки NULL в SQL используются только операторы IS NULL / IS NOT NULL.',
        options: [
          { label: 'A', text: 'email = NULL', isCorrect: false, whyWrong: 'Сравнение = NULL не работает по правилам трёхзначной логики SQL.' },
          { label: 'B', text: 'email IS NULL', isCorrect: true },
          { label: 'C', text: 'email LIKE NULL', isCorrect: false, whyWrong: 'LIKE работает только со строковыми шаблонами.' },
          { label: 'D', text: 'email == 0', isCorrect: false, whyWrong: '0 — это число, а не NULL.' },
        ],
      },
      {
        type: 'single',
        difficulty: 'hard',
        prompt: 'В каком предложении SQL указывается условие фильтрации для агрегатной функции `COUNT(*) > 5`?',
        explanation: 'HAVING фильтрует сгруппированные результаты после выполнения GROUP BY.',
        options: [
          { label: 'A', text: 'WHERE', isCorrect: false, whyWrong: 'WHERE выполняется до группировки.' },
          { label: 'B', text: 'ORDER BY', isCorrect: false, whyWrong: 'ORDER BY отвечает за сортировку.' },
          { label: 'C', text: 'HAVING', isCorrect: true },
          { label: 'D', text: 'DISTINCT', isCorrect: false, whyWrong: 'DISTINCT удаляет дубликаты.' },
        ],
      },
    ],
  },
  {
    sectionSlug: 'information-systems',
    topicCode: '11',
    slug: 'modern-it-startup-3d-blender',
    titleRu: '11. Современные тенденции развития ИТ. IT Startup. 3D-моделирование',
    titleKk: '11. АТ даму үрдістері. IT Startup. 3D-модельдеу',
    summaryRu:
      'AI, ML, нейронные сети, Big Data, Cloud, IoT, Blockchain, VR/AR, робототехника, IT Startup (MVP, бизнес-модель, краудфандинг) и 3D-моделирование в Blender.',
    difficulty: 'medium',
    orderIndex: 3,
    estimatedMinutes: 35,
    subtopics: [
      'AI, машинное обучение, нейронные сети и Big Data',
      'Облачные вычисления, IoT, Blockchain, VR/AR и робототехника',
      'IT Startup: идея, ЦА, рынок, MVP, прототипирование, финансирование',
      '3D-моделирование: координаты X/Y/Z, вершины/рёбра/грани, полигоны',
      'Примитивы, модификаторы, материалы, свет, камеры, рендеринг и Blender',
    ],
    objectives: [
      'Различать AI, машинное обучение и нейронные сети, VR и AR, IoT и Blockchain.',
      'Описывать путь запуска IT-стартапа от проблемы и MVP до масштабирования и краудфандинга.',
      'Объяснять основы 3D-графики (X/Y/Z, меш, полигон, модификаторы, рендеринг) и интерфейс Blender.',
    ],
    prerequisites: ['Базовые знания о сетях и программном обеспечении.'],
    introduction:
      'Эта тема объединяет технологии XXI века, создание собственного IT-продукта и основы 3D-графики. Внимание: раздел **3D-моделирование / Blender** дополнен официальной документацией Blender, так как в загруженных PDF Educon он раскрыт недостаточно.',
    simpleExplanation:
      '**1. Современные IT-технологии:**\n' +
      '- **AI → ML → Нейронные сети:** *AI (ИИ)* — широкая область систем, решающих интеллектуальные задачи; *ML (машинное обучение)* — подмножество AI, где модель учится на данных (с учителем, без учителя, с подкреплением); *нейронные сети* — модели из слоёв искусственных нейронов.\n' +
      '- **Big Data (Большие данные):** характеризуются правилом «3V» — Volume (объём), Velocity (скорость), Variety (разнообразие).\n' +
      '- **Облачные вычисления:** модели **IaaS** (инфраструктура/серверы), **PaaS** (платформа для разработки), **SaaS** (готовое ПО в браузере).\n' +
      '- **IoT (Интернет вещей):** сеть датчиков и умных устройств, обменивающихся данными без постоянного участия человека.\n' +
      '- **Blockchain:** распределённый неизменяемый реестр блоков, связанных криптографическим хэшем.\n' +
      '- **VR vs AR:** *VR* полностью погружает в виртуальный мир (шлем); *AR* накладывает цифровые объекты на реальный мир (камера смартфона, очки).\n\n' +
      '**2. IT Startup:** временная организация для поиска масштабируемой бизнес-модели. Этапы: поиск проблемы → идея → целевая аудитория и анализ рынка/конкурентов → бизнес-модель → **MVP (минимально жизнеспособный продукт)** → прототип и обратная связь → масштабирование. Финансирование: свои средства (bootstrapping), гранты, **краудфандинг** (Kickstarter, Indiegogo), бизнес-ангелы и венчурные фонды.\n\n' +
      '**3. 3D-моделирование и основы Blender:**\n' +
      '- Пространство задаётся тремя осями: **X** (ширина), **Y** (глубина), **Z** (высота в Blender).\n' +
      '- Любая полигональная модель (**mesh**) состоит из: **вершин (vertices)**, **рёбер (edges)** и **граней / полигонов (faces)**.\n' +
      '- **Примитивы:** куб, сфера, цилиндр, конус, тор. **Модификаторы:** неразрушающие операции (Mirror, Subdivision Surface, Bevel, Array).\n' +
      '- **Материалы и текстуры** задают цвет, шероховатость и блеск; **источники света и камера** строят кадр; **рендеринг** (Cycles / Eevee в Blender) превращает 3D-сцену в итоговое изображение или видео.',
    keyConcepts: [
      { term: 'MVP (Minimum Viable Product)', definition: 'Минимальная рабочая версия продукта для быстрой проверки гипотезы на реальных пользователях.' },
      { term: 'Краудфандинг', definition: 'Коллективный сбор финансирования проекта от большого числа людей через онлайн-платформы.' },
      { term: 'Blockchain', definition: 'Децентрализованная цепочка криптографически связанных блоков данных.' },
      { term: 'Mesh (полигональная сетка)', definition: '3D-объект, состоящий из вершин (vertices), рёбер (edges) и граней (faces).' },
      { term: 'Рендеринг', definition: 'Процесс расчёта финального 2D-изображения или анимации из 3D-сцены с учётом света и материалов.' },
    ],
    formulas: [],
    visuals: [
      {
        type: 'mermaid',
        title: 'Путь запуска IT-стартапа (от идеи к масштабированию)',
        content: `flowchart LR
  P["Проблема и идея"] --> A["ЦА и анализ рынка"]
  A --> MVP["Прототип / MVP"]
  MVP --> F["Тесты и обратная связь"]
  F --> S["Бизнес-модель и рост"]`,
      },
      {
        type: 'mermaid',
        title: 'Пайплайн 3D-моделирования в Blender',
        content: `flowchart LR
  PRIM["Примитивы (Cube/Sphere)"] --> MESH["Редактирование Mesh<br/>(вершины, рёбра, грани)"]
  MESH --> MOD["Модификаторы<br/>(Mirror, Bevel, Subsurf)"]
  MOD --> MAT["Материалы, текстуры,<br/>свет и камера"]
  MAT --> REN["Рендеринг<br/>(Eevee / Cycles)"]`,
      },
    ],
    examples: [
      { title: 'Пример 1: Различие VR и AR в жизни', steps: ['AR: навигационная стрелка поверх реальной дороги на экране смартфона.', 'VR: полный 3D-тренажёр для пилотов в шлеме виртуальной реальности.'] },
      { title: 'Пример 2: Быстрое моделирование симметричного объекта в Blender', steps: ['Добавляем примитив Cube.', 'Включаем модификатор **Mirror** по оси X — изменяем только половину, вторая строится автоматически.', 'Нажимаем `G` (move), `R` (rotate), `S` (scale) для трансформации, `F12` — рендер.'] },
    ],
    practicalCases: [
      { title: 'Зачем нужен MVP стартапу?', scenario: 'Команда хочет год разрабатывать мобильное приложение в закрытую.', solution: 'Сначала запускают MVP за 2 недели (простой бот или лендинг), чтобы проверить реальный спрос и не потратить бюджет впустую.' },
    ],
    interestingFacts: ['Blender — полностью бесплатный Open Source 3D-пакет, на котором создают инди-фильмы, игровые ассеты и научные визуализации.'],
    commonMistakes: [
      { mistake: 'Считать, что VR и AR — одно и то же.', how_to_avoid: 'VR заменяет реальность полностью; AR дополняет реальный мир цифровыми слоями.' },
      { mistake: 'Путать вершину, ребро и грань в 3D-модели.', how_to_avoid: 'Вершина = точка, ребро = отрезок между 2 точками, грань = поверхность (треугольник/четырёхугольник).' },
    ],
    entWalkthroughs: [
      { task: 'Какое преимущество даёт технология Blockchain?', solution: 'Данные распределены между узлами, а изменение старого блока ломает цепочку хэшей.', answer: 'Децентрализация и защита записей от незаметного изменения.' },
    ],
    practiceTasks: [
      { level: 'Начальный', task: 'Приведите по одному примеру использования IaaS, PaaS и SaaS.', hint: 'Google Docs — SaaS.' },
      { level: 'Средний', task: 'Опишите MVP для школьного сервиса подготовки к ЕНТ.', hint: 'Минимальная функция, приносящая пользу уже сейчас.' },
      { level: 'Продвинутый', task: 'Перечислите, из каких 3 базовых элементов состоит полигональная модель в Blender и какие оси задают 3D-пространство.', hint: 'Vertices, Edges, Faces; X, Y, Z.' },
    ],
    summary: 'AI ⊃ ML ⊃ нейросети. Cloud: IaaS/PaaS/SaaS. IoT — умные датчики, Blockchain — неизменяемый реестр. Стартап идёт через MVP и обратную связь. 3D-модель (Blender) строится из вершин, рёбер и граней в осях X/Y/Z.',
    sources: [
      { title: 'ENT Educon, Книга 2 (2023)', group: 'B', pageRange: 'стр. 88–134', notes: 'ML, нейросети, Blockchain, IoT, VR/AR, IT Startup, краудфандинг' },
      { title: 'Blender Official Manual (Supplement — gap filled)', group: 'C', url: 'https://docs.blender.org/manual/en/latest/', notes: '3D-координаты, mesh, модификаторы, материалы, освещение и рендеринг (Eevee/Cycles)' },
    ],
    questions: [
      {
        type: 'single',
        difficulty: 'basic',
        prompt: 'Что означает аббревиатура MVP при запуске IT-стартапа?',
        explanation: 'MVP (Minimum Viable Product) — минимально жизнеспособный продукт для проверки идеи на пользователях.',
        options: [
          { label: 'A', text: 'Минимально жизнеспособный продукт', isCorrect: true },
          { label: 'B', text: 'Максимальный виртуальный процессор', isCorrect: false, whyWrong: 'Не связано со стартапами.' },
          { label: 'C', text: 'Мобильный видеопроигрыватель', isCorrect: false, whyWrong: 'Это прикладное ПО.' },
          { label: 'D', text: 'Многоуровневый протокол', isCorrect: false, whyWrong: 'Относится к сетям.' },
        ],
      },
      {
        type: 'single',
        difficulty: 'medium',
        prompt: 'Из каких трёх базовых геометрических элементов состоит полигональная 3D-модель (mesh)?',
        explanation: 'Любая сетка в 3D (включая Blender) строится из вершин (vertices), рёбер (edges) и граней (faces).',
        options: [
          { label: 'A', text: 'Вершины, рёбра и грани', isCorrect: true },
          { label: 'B', text: 'Пиксели, шрифты и слои', isCorrect: false, whyWrong: 'Это элементы 2D-растра.' },
          { label: 'C', text: 'Теги, атрибуты и стили', isCorrect: false, whyWrong: 'Это HTML/CSS.' },
          { label: 'D', text: 'Записи, поля и ключи', isCorrect: false, whyWrong: 'Это реляционная БД.' },
        ],
      },
    ],
  },
];
