# LOC-04 Traceability: Localization Center (architecture and prototype)

Пакет: LOC-04 Architecture & Prototype. Основний документ: [LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md](LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md).
Специфікація прототипу з ревізіями: [LOCALIZATION_CENTER.md](../design/prototypes/LOCALIZATION_CENTER.md).

| Вимога                                                    | Статус                                  | Доказ                                                                                                  |
| --------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| PR #391 злито в main                                      | Done                                    | `6b7a08bd` (squash)                                                                                    |
| LOC-04A: аудит адміністративної межі                      | Done (аудит)                            | §1 архітектури                                                                                         |
| Межа адміністрування: повноцінної сесії немає             | **Блокер, відкрито**                    | `UnavailableAdminSessionBoundary` (default deny)                                                       |
| Межа: план інтеграції описано, не реалізовано             | Done (план)                             | §1.4 архітектури                                                                                       |
| LOC-04B: матриця UI → GraphQL → доступність               | Done                                    | §2.2 архітектури                                                                                       |
| LOC-04B: gaps API зафіксовано                             | Done                                    | §2.3 архітектури                                                                                       |
| LOC-04B: пропозиція optimistic concurrency                | Done (пропозиція)                       | §3 архітектури                                                                                         |
| Optimistic concurrency реалізовано                        | **Не робилось (за вимогою)**            | —                                                                                                      |
| LOC-04C: інформаційна архітектура і альтернатива          | Done                                    | §4 архітектури                                                                                         |
| LOC-04D: прототип у Design Studio, Revision 01            | **Visual acceptance rejected**          | Власник: UI/UX не відповідає мокапу; функціональна і архітектурна частини не відхилені. Специфікація, розділ 0 |
| 23 сценарії прототипу                                     | Done (Revision 01 і 02)                 | `model.ts` (`SCENARIO_SETUPS`), `metadata.ts`                                                          |
| Коректна семантика покриття (uk = джерело, без 0%)        | Done (Revision 02)                      | `coverageOf` (`effective` vs editorial), тести в `model.spec.ts`, специфікація розділ 7                |
| Design fidelity: Огляд за мокапом                         | Revision 03 реалізовано, **очікує приймання** | Hero «Локалізація», KPI-ряд з п’яти карток, аналітика 41/29/28, AI-картка без операцій. Знімок `revision-03/control-1536x1024-overview.png` |
| Design fidelity: Revision 02 (попередня спроба)           | Замінено Revision 03                     | Знімки `revision-02/` збережено як історію                                                  |
| Design fidelity: робочий простір з панеллю редагування    | Revision 03 реалізовано, **очікує приймання** | Таблиця 71% і редактор 29% на `xl`, прапорці мов, місця використання (демо). Знімок `revision-03/desktop-translations-workspace.png` |
| Design fidelity: Мови, Реєстр, Історія в одній системі    | Частково                                | Та сама система карток і таблиць. Точні відступи і дії в рядку ще потребують полірування, див. розділ 12 |
| Таблиця відхилень від мокапу (Reference → Implementation → Deviation → Reason) | Done                  | `LOCALIZATION_CENTER.md`, розділ 12                                                                    |
| Симуляція без GraphQL-мутацій                             | Done                                    | браузерний тест перевіряє нуль GraphQL-мутацій (крім `touchPresence` оболонки)                         |
| Горизонтальне переповнення                                | Done (0 px)                             | 9 знімків Revision 02: 6 desktop, 2 mobile, оболонка                                                   |
| Unit, lint, typecheck                                     | Done                                    | 98 з 98 unit, lint і typecheck пройшли на Revision 02                                                  |
| Browser smoke CI-командою на Revision 02                  | Done: 47 passed, 1 skipped (існуючий skip) |
| Візуальне приймання власником Revision 02                 | **Відкрито**                            | прототип не Approved                                                                                   |
| Визначення моделі доступу owner-only чи явне надання      | **Відкрито (рішення 1)**                | §6 архітектури                                                                                         |
| Видалення мови (LOC-09)                                   | Не відкрито (за планом)                 | —                                                                                                      |
| LOC-05 масові операції                                    | Не почато (за вимогою)                  | —                                                                                                      |
| LOC-06 міграція інтерфейсу                                | Не почато (за вимогою)                  | —                                                                                                      |
| LOC-04 production-реалізація                              | Не почато (за вимогою)                  | —                                                                                                      |
