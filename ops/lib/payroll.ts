import { prisma } from "./db";

// Moroccan payroll — the rates live in PayrollSettings (editable in Paie › Paramètres) because they
// change with each finance law; the values below are only the starting defaults. They are an
// indicative calculation for the agency to check, not a substitute for its accountant.
//
// Defaults (finance law 2025, unchanged for 2026 as far as these defaults go):
// - IR annual barème: 0–40 000 exempt; 10/20/30/34/37 % with the usual "somme à déduire".
// - Frais professionnels: 35 % if annual gross taxable ≤ 78 000 MAD, else 25 %, capped 35 000/yr.
// - Family deduction: 500 MAD per dependant per year, max 6.
// - CNSS social benefits: 4.48 % employee / 8.98 % employer on salary capped at 6 000 MAD/month.
// - AMO: 2.26 % employee / 4.11 % employer, no ceiling. Family allowances 6.40 % and vocational
//   training tax 1.60 %, employer only, no ceiling.
export type PayrollRates = {
  irBrackets: { upTo: number | null; rate: number; deduction: number }[]; // annual MAD
  cnssEmployee: number;
  cnssEmployer: number;
  cnssCeiling: number; // MAD / month
  amoEmployee: number;
  amoEmployer: number;
  familyAllowance: number;
  tfp: number;
  profLowRate: number;
  profHighRate: number;
  profThreshold: number; // annual MAD
  profCap: number; // annual MAD
  familyPerPerson: number; // annual MAD
  familyMaxPersons: number;
};

export const DEFAULT_RATES: PayrollRates = {
  irBrackets: [
    { upTo: 40000, rate: 0, deduction: 0 },
    { upTo: 60000, rate: 10, deduction: 4000 },
    { upTo: 80000, rate: 20, deduction: 10000 },
    { upTo: 100000, rate: 30, deduction: 18000 },
    { upTo: 180000, rate: 34, deduction: 22000 },
    { upTo: null, rate: 37, deduction: 27400 },
  ],
  cnssEmployee: 4.48,
  cnssEmployer: 8.98,
  cnssCeiling: 6000,
  amoEmployee: 2.26,
  amoEmployer: 4.11,
  familyAllowance: 6.4,
  tfp: 1.6,
  profLowRate: 35,
  profHighRate: 25,
  profThreshold: 78000,
  profCap: 35000,
  familyPerPerson: 500,
  familyMaxPersons: 6,
};

export async function getPayrollRates(): Promise<PayrollRates> {
  const row = await prisma.payrollSettings.findFirst();
  if (!row) return DEFAULT_RATES;
  try {
    return { ...DEFAULT_RATES, ...(JSON.parse(row.data) as Partial<PayrollRates>) };
  } catch {
    return DEFAULT_RATES;
  }
}

// Prime d'ancienneté (Code du travail, art. 350): 5 % after 2 years, 10 % after 5, 15 % after 12,
// 20 % after 20, 25 % after 25.
export function seniorityRate(hireDate: Date, at: Date): number {
  const years = (at.getTime() - hireDate.getTime()) / (365.25 * 86_400_000);
  if (years >= 25) return 25;
  if (years >= 20) return 20;
  if (years >= 12) return 15;
  if (years >= 5) return 10;
  if (years >= 2) return 5;
  return 0;
}

export type PayslipInput = {
  baseSalaryMinor: number;
  seniorityRatePct: number;
  bonusesMinor: number;
  overtimeMinor: number;
  allowancesMinor: number;
  advanceMinor: number;
  dependants: number;
};

const r2 = (x: number) => Math.round(x);

export function computePayslip(input: PayslipInput, rates: PayrollRates) {
  const seniorityBonusMinor = r2((input.baseSalaryMinor * input.seniorityRatePct) / 100);
  const grossMinor = input.baseSalaryMinor + seniorityBonusMinor + input.bonusesMinor + input.overtimeMinor;

  const cnssBase = Math.min(grossMinor, rates.cnssCeiling * 100);
  const cnssEmployeeMinor = r2((cnssBase * rates.cnssEmployee) / 100);
  const amoEmployeeMinor = r2((grossMinor * rates.amoEmployee) / 100);

  // Professional expenses are judged on the annualised gross taxable salary.
  const annualGross = (grossMinor / 100) * 12;
  const profRate = annualGross <= rates.profThreshold ? rates.profLowRate : rates.profHighRate;
  const profExpensesMinor = Math.min(r2((grossMinor * profRate) / 100), r2((rates.profCap * 100) / 12));

  const netTaxableMinor = Math.max(0, grossMinor - profExpensesMinor - cnssEmployeeMinor - amoEmployeeMinor);

  // IR on the annualised net taxable, brought back to the month.
  const annualNetTaxable = (netTaxableMinor / 100) * 12;
  const bracket = rates.irBrackets.find((b) => b.upTo == null || annualNetTaxable <= b.upTo) ?? rates.irBrackets[rates.irBrackets.length - 1];
  const annualIrBeforeFamily = Math.max(0, (annualNetTaxable * bracket.rate) / 100 - bracket.deduction);
  const familyAnnual = Math.min(input.dependants, rates.familyMaxPersons) * rates.familyPerPerson;
  const annualIr = Math.max(0, annualIrBeforeFamily - (annualIrBeforeFamily > 0 ? familyAnnual : 0));
  const irMinor = r2((annualIr * 100) / 12);
  const familyDeductionMinor = annualIrBeforeFamily > 0 ? r2((Math.min(familyAnnual, annualIrBeforeFamily) * 100) / 12) : 0;

  const netPayMinor = grossMinor + input.allowancesMinor - cnssEmployeeMinor - amoEmployeeMinor - irMinor - input.advanceMinor;

  const employerCnssMinor = r2((cnssBase * rates.cnssEmployer) / 100);
  const employerAmoMinor = r2((grossMinor * rates.amoEmployer) / 100);
  const employerFamilyMinor = r2((grossMinor * rates.familyAllowance) / 100);
  const employerTfpMinor = r2((grossMinor * rates.tfp) / 100);
  const employerChargesMinor = employerCnssMinor + employerAmoMinor + employerFamilyMinor + employerTfpMinor;
  const employerCostMinor = grossMinor + input.allowancesMinor + employerChargesMinor;

  return {
    seniorityBonusMinor,
    grossMinor,
    cnssEmployeeMinor,
    amoEmployeeMinor,
    irMinor,
    netPayMinor,
    employerChargesMinor,
    employerCostMinor,
    details: {
      seniorityRatePct: input.seniorityRatePct,
      cnssBaseMinor: cnssBase,
      profRate,
      profExpensesMinor,
      netTaxableMinor,
      irBracketRate: bracket.rate,
      familyDeductionMinor,
      employerCnssMinor,
      employerAmoMinor,
      employerFamilyMinor,
      employerTfpMinor,
      rates,
    },
  };
}

export type PayslipDetails = ReturnType<typeof computePayslip>["details"];
