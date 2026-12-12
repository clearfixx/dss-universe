# LOC-04 Traceability: Localization Center (architecture and prototype)

Пакет: LOC-04 Architecture & Prototype. Основний документ: [LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md](LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md).

| Вимога                                               | Статус                       | Доказ                                                                                             |
| ---------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------- |
| PR #391 злито в main                                 | Done                         | `6b7a08bd` (squash)                                                                               |
| LOC-04A: аудит адміністративної межі                 | Done (аудит)                 | §1 архітектури                                                                                    |
| Межа адміністрування: повноцінної сесії немає        | **Блокер, відкрито**         | `UnavailableAdminSessionBoundary` (default deny)                                                  |
| Межа: план інтеграції описано, не реалізовано        | Done (план)                  | §1.4 архітектури                                                                                  |
| LOC-04B: матриця UI → GraphQL → доступність          | Done                         | §2.2 архітектури                                                                                  |
| LOC-04B: gaps API зафіксовано                        | Done                         | §2.3 архітектури                                                                                  |
| LOC-04B: пропозиція optimistic concurrency           | Done (пропозиція)            | §3 архітектури                                                                                    |
| Optimistic concurrency реалізовано                   | **Не робилось (за вимогою)** | —                                                                                                 |
| LOC-04C: інформаційна архітектура і альтернатива     | Done                         | §4 архітектури                                                                                    |
| LOC-04D: прототип у Design Studio                    | Done (чернетка)              | `features/design-prototypes/localization-center`, `docs/design/prototypes/LOCALIZATION_CENTER.md` |
| 23 сценарії прототипу (вимога 20 + стани)            | Done                         | `model.ts` (`SCENARIO_SETUPS`), `metadata.ts`                                                     |
| Симуляція без GraphQL-мутацій                      | Done                         | браузерний тест перевіряє нуль GraphQL-мутацій (крім touchPresence оболонки)                                            |
| Перевірка переповнення 390 / 1440                    | Done (0 px)                  | вимірювання, 12 екранів                                                                           |
| Unit, lint, typecheck, browser smoke                 | Done                         | див. розділ 14 специфікації                                                                       |
| Візуальне прийняття власником                        | **Відкрито**                 | прототип не Approved                                                                              |
| Визначення моделі доступу owner-only чи явне надання | **Відкрито (рішення 1)**     | §6 архітектури                                                                                    |
| Видалення мови (LOC-09)                              | Не відкрито (за планом)      | —                                                                                                 |
| LOC-05 масові операції                               | Не почато (за вимогою)       | —                                                                                                 |
| LOC-06 міграція інтерфейсу                           | Не почато (за вимогою)       | —                                                                                                 |
| LOC-04 production-реалізація                         | Не почато (за вимогою)       | —                                                                                                 |
