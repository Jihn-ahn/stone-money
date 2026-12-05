# 데이터 모델

> 2단계 산출물. IndexedDB(브라우저 안의 데이터베이스)에 Dexie.js로 저장하는 표(테이블) 설계다.
> 기획서 '데이터 모델' 제안을 바탕으로 하고, 달라진 점은 맨 아래에 모았다.

## 공통 규칙
- `id`: 문자열 UUID(`crypto.randomUUID()`). 백업/복원 때 번호가 꼬이지 않게 한다.
- 금액: 정수(원). 이율: 연 % 숫자(예: `3.5`).
- 날짜: 한국 시간 `YYYY-MM-DD` 문자열. 시각이 필요한 곳(체크 시각 등)만 ISO 문자열.
- 급여 주기 식별자 `cycleId` = 그 주기의 시작일(`YYYY-MM-DD`).
- 순서가 있는 목록은 `order` 숫자로 정렬한다.

## 관계 한눈에 보기

```mermaid
erDiagram
    SalaryProfile ||--o{ PayCycle : "주기 생성"
    PayCycle ||--o{ Distribution : "통장별 분배"
    PayCycle ||--o{ FixedPayment : "고정비 납부"
    Account ||--o{ Distribution : ""
    Account ||--o| Loan : "대출 상세"
    Account ||--o{ Transaction : "지출"
    Account ||--o{ Transfer : "이동"
    Account ||--o{ Goal : "연결"
    FixedExpense ||--o{ FixedPayment : ""
    Category ||--o{ Transaction : ""
    AllocationRule ||--o{ PayCycle : "주기 시작 시 복사"
```

## 표 목록

### salaryProfile (1행)
| 필드 | 설명 |
|---|---|
| history | `[{ effectiveFrom, netPay, payday, weekendAdjust }]` 적용 시작 주기별 변경 이력. 현재 값 = 마지막 항목 |
| minLivingCost | 최소 생활비 (기본값 = 온보딩 때 생활비 배분액) |

### payCycles
| 필드 | 설명 |
|---|---|
| id | 주기 시작일 (= cycleId). 공휴일 대응으로 직접 조정 가능 |
| endDate | 주기 마지막 날 (다음 월급일 전날) |
| salary | 이번 주기 월급액 (이번 주기만 수정 가능) |
| closed | 주기 마감 처리 여부 |
| isFirst | 앱을 처음 시작한 주기 |
| closingAction | `'carryOver'` \| `'moveToSaving'` + 옮긴 통장 (마감 기록) |
| fixedAdjust | 고정비 합계가 바뀌어 고정비 분배액을 자동 조정한 금액(+면 생활비에서 가져옴). 홈 배너 안내용 |

### accounts
| 필드 | 설명 |
|---|---|
| id, name, order, color, icon | |
| kind | `'cash'`(입출금) \| `'saving'`(저축형) |
| subtype | 입출금: `'living'` `'fixed'` `'free'` / 저축형: `'installment'`(적금) `'deposit'`(예금) `'invest'` `'emergency'` `'debt'` |
| productName | 은행/상품명 (선택) |
| rate | 연이율 또는 기대수익률(%) |
| interestType | `'simple'`(단리) \| `'monthlyCompound'`(월복리) \| `'none'` (세부 유형에서 정해짐) |
| openingBalance | 처음 등록할 때 입력한 잔액 |
| balance | 현재 잔액 (기록으로 다시 계산한 값과 일치해야 함) |
| maturityDate | 만기일 (적금·예금) |
| status | `'active'` \| `'matured'`(만기 완료, 보관) |
| deletable | 생활비·고정비 통장은 `false` |

### loans (부채상환 통장 상세, 계좌와 1:1)
| 필드 | 설명 |
|---|---|
| accountId | 연결된 대출 통장 |
| startPrincipal | 시작 원금 (진행률 계산 기준) |
| principal | 남은 원금 |
| rate | 연이율 |
| method | `'amortized'`(원리금균등) \| `'fixedAmount'`(실제 월 상환액 직접 입력) |
| monthlyPayment | 월 상환액 (최소 상환액) |
| remainingMonths | 남은 상환 개월 수 (또는 목표 완납일에서 계산) |
| totalInterestPaid, totalPrincipalPaid | 누적 표시용 (기록으로 재계산 가능) |

### allocationRules
| 필드 | 설명 |
|---|---|
| id | |
| effectiveFrom | 적용 시작 주기 |
| items | `[{ accountId, amount }]` 합계 = 그때 실수령액 |

### distributions (주기 × 통장 한 줄)
| 필드 | 설명 |
|---|---|
| id, cycleId, accountId | |
| amount | 이번 주기 이 통장에 넣을 금액 (주기 시작 시 규칙에서 복사, 이번 주기만 수정 가능) |
| checked, checkedAt | 이체 완료 체크 / 시각. 체크 취소하면 반영 금액을 되돌림 |
| preApplied | [이번 달은 이미 나눴어요]로 완료 처리 → 잔액에 반영하지 않음 |
| interestPart, principalPart | 대출 통장일 때 체크 순간 계산한 이자/원금 상환분 (취소할 때 그대로 되돌리기 위해 저장) |

### fixedExpenses
| 필드 | 설명 |
|---|---|
| id, name, order, active | |
| kind | `'monthly'` \| `'annual'` \| `'lumpSum'`("합계만 입력" 한 항목) |
| amount | 매달 금액 또는 연 금액 |
| dueDay | 매달 납부일 (monthly) |
| dueMonth | 납부월 1~12 (annual) |
| lastPaidCycleId | 연간 지출을 마지막으로 낸 주기 (적립액 계산 기준) |

### fixedPayments (주기 × 고정비 항목 한 줄)
| 필드 | 설명 |
|---|---|
| id, cycleId, fixedExpenseId | |
| plannedAmount | 매달: 예정 금액 / 연간: 이번 주기 적립액 (결정 1: 매 주기 다시 계산한 값) |
| paid, paidAmount, paidDate | 납부 체크, 실제 납부 금액(수정 가능), 날짜 |

### transactions (지출)
| 필드 | 설명 |
|---|---|
| id, accountId, categoryId | 생활비·자유 통장만 |
| amount, date, memo | |
| payMethod | `'cash'`(현금·체크카드) \| `'credit'` \| 없음 |

### transfers (통장 사이 이동, 잔액 보정)
| 필드 | 설명 |
|---|---|
| id, date, memo, amount | |
| kind | `'maturity'`(만기 이동) `'emergency'`(비상금 쓰기) `'closing'`(남은 생활비 이동) `'extraRepayment'`(추가 상환) `'adjust'`(실제 잔액 맞추기·평가액 업데이트) |
| fromAccountId, toAccountId | `adjust`는 `toAccountId`만 쓰고, amount에 차이 금액(음수 가능)을 기록 |
| groupId | 만기 금액을 여러 통장에 나눠 옮길 때 같은 묶음 표시 |
| option | 추가 상환 시 `'shortenTerm'` \| `'lowerPayment'` |

### extraIncomes [2차]
| 필드 | 설명 |
|---|---|
| id, date, amount, memo | |
| splits | `[{ accountId, amount }]` 합계 = amount |

### goals [2차]
| 필드 | 설명 |
|---|---|
| id, name, priority | 부채 목표 포함 전체 우선순위 |
| type | `'saving'` \| `'emergency'` \| `'debt'` |
| targetAmount | 목표 금액 (부채는 대출 잔액 0이 목표) |
| termMonths 또는 targetDate | 둘 중 하나 |
| rateOverride | 목표별로 바꾼 이율 (없으면 통장 이율) |
| accountId | 연결 통장 (부채 목표는 대출 통장과 1:1) |

### categories
| 필드 | 설명 |
|---|---|
| id, name, icon, order | 기본: 식비, 교통, 쇼핑, 문화, 의료, 경조사, 기타 |
| isFallback | '기타'만 `true`, 삭제 불가 (다른 카테고리 삭제 시 지출이 여기로 옮겨짐) |

### settings (1행)
| 필드 | 설명 |
|---|---|
| pinHash, pinSalt, pinIterations | PIN 잠금 [3차] |
| pinFailCount, pinLockedUntil | 틀린 횟수, 대기 끝나는 시각 [3차] |
| autoLockMinutes | 기본 5 [3차] |
| closingDefault | 남은 생활비 기본 처리 (없으면 매번 묻기) |
| lastBackupAt | 마지막 백업일 |
| dismissedBanners | 닫은 배너 키 목록 (예: `fixedDue:항목id:2026-12-25`) |
| onboardingStep | 온보딩 진행 단계 (끝나면 `done`) |
| onboardingDraft | 온보딩 입력값 임시 저장본 (완료하면 실제 표들로 옮기고 지움) |
| persistGranted | 저장소 보호 요청 결과 |

## 잔액 다시 계산 규칙 (검증 함수로 테스트)
```
잔액 = openingBalance
     + 체크된 distributions.amount            (대출 통장은 원금에 반영: principal − principalPart)
     + extraIncomes 중 이 통장 몫
     + transfers 받은 금액 − transfers 보낸 금액 (adjust는 차이만큼 ±)
     − transactions 합계                        (생활비·자유)
     − 납부 체크된 fixedPayments.paidAmount     (고정비 통장)
```

## 기획서 제안과 달라진 점
1. `MonthlyDistribution` → **distributions**: 주기 하나에 통장별 줄을 따로 저장. 통장마다 체크·취소를 따로 하기 쉽다.
2. **이번 주기 전용 분배**는 별도 규칙을 만들지 않고 그 주기의 distributions 금액을 바꿔 처리한다.
3. **transfers에 `adjust` 종류 추가**: 결정 2의 [실제 잔액 맞추기]와 투자 [평가액 업데이트]를 기록으로 남겨, 잔액 재계산이 맞도록 한다.
4. **fixedExpenses에 `lumpSum` 종류와 `lastPaidCycleId` 추가**: "합계만 입력"과 결정 1(연간 지출 자동 조정) 계산에 필요하다.
5. **accounts에 `openingBalance` 추가**: 잔액 재계산의 시작점.
6. **settings에 `onboardingStep`, `persistGranted`, PIN 실패 기록 추가**.
7. **payCycles에 `fixedAdjust` 추가**: 결정 1의 자동 조정을 배너로 알리기 위해 조정 금액을 남긴다.
