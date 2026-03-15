/**
 * Australian Medicare Levy Calculator 2024-25
 * Covers: Medicare Levy, Medicare Levy Surcharge (MLS),
 * Lifetime Health Cover (LHC) loading, and PHI cost comparison.
 */

(function () {
    'use strict';

    // === Thresholds & Rates (2024-25 FY) ===
    const MEDICARE_LEVY_RATE = 0.02; // 2%
    const SHADE_IN_RATE = 0.10;      // 10% of excess above low-income threshold

    const LOW_INCOME_THRESHOLD = {
        single: 26000,
        family: 43846
    };

    const FAMILY_CHILD_ADDITION = 4027; // per dependent child

    // The shade-in upper limit: where full 2% levy equals 10% of excess
    // single: 26000 + (26000 * 0.02) / 0.10 = 26000 + 5200 = 31200
    // family base: 43846 + (43846 * 0.02) / 0.10 = 43846 + 8769.2 = 52615.2
    function getShadeInUpperLimit(threshold) {
        return threshold + (threshold * MEDICARE_LEVY_RATE) / SHADE_IN_RATE;
    }

    // MLS thresholds (income for surcharge purposes)
    const MLS_THRESHOLDS = {
        single: [
            { min: 0, max: 93000, rate: 0 },
            { min: 93001, max: 108000, rate: 0.01 },
            { min: 108001, max: 144000, rate: 0.0125 },
            { min: 144001, max: Infinity, rate: 0.015 }
        ],
        family: [
            { min: 0, max: 186000, rate: 0 },
            { min: 186001, max: 216000, rate: 0.01 },
            { min: 216001, max: 288000, rate: 0.0125 },
            { min: 288001, max: Infinity, rate: 0.015 }
        ]
    };

    // LHC loading: 2% per year over 30 without PHI, capped at 70%
    const LHC_LOADING_RATE = 0.02;
    const LHC_LOADING_CAP = 0.70;

    // Estimated average annual PHI premiums by tier (single, indicative)
    const PHI_ESTIMATES = {
        basic: 1200,
        bronze: 1800,
        silver: 2800,
        gold: 4200
    };

    // === DOM Elements ===
    const form = document.getElementById('calculator-form');
    const taxableIncomeInput = document.getElementById('taxable-income');
    const familyStatusSelect = document.getElementById('family-status');
    const dependentsGroup = document.getElementById('dependents-group');
    const dependentsInput = document.getElementById('dependents');
    const hasPhiCheckbox = document.getElementById('has-phi');
    const phiDetails = document.getElementById('phi-details');
    const phiTierSelect = document.getElementById('phi-tier');
    const phiAnnualCostInput = document.getElementById('phi-annual-cost');
    const ageInput = document.getElementById('age');
    const yearsWithoutPhiInput = document.getElementById('years-without-phi');
    const resultsSection = document.getElementById('results');

    // === Toggle visibility ===
    familyStatusSelect.addEventListener('change', function () {
        dependentsGroup.style.display = this.value === 'family' ? 'block' : 'none';
    });

    hasPhiCheckbox.addEventListener('change', function () {
        phiDetails.style.display = this.checked ? 'block' : 'none';
    });

    // === Calculation ===
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        calculate();
    });

    function formatCurrency(amount) {
        return '$' + amount.toLocaleString('en-AU', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function calculate() {
        const income = parseFloat(taxableIncomeInput.value) || 0;
        const familyStatus = familyStatusSelect.value;
        const dependents = parseInt(dependentsInput.value) || 0;
        const hasPhi = hasPhiCheckbox.checked;
        const phiTier = phiTierSelect.value;
        const phiAnnualCost = parseFloat(phiAnnualCostInput.value) || 0;
        const age = parseInt(ageInput.value) || 0;
        const yearsWithoutPhi = parseInt(yearsWithoutPhiInput.value) || 0;

        // 1. Medicare Levy
        const levyResult = calculateMedicareLevy(income, familyStatus, dependents);

        // 2. Medicare Levy Surcharge
        const mlsResult = calculateMLS(income, familyStatus, hasPhi);

        // 3. Lifetime Health Cover loading
        const lhcLoading = calculateLHCLoading(yearsWithoutPhi);

        // 4. Totals
        const totalMedicareCosts = levyResult.amount + mlsResult.amount;

        // 5. Comparison
        const phiPremium = hasPhi ? phiAnnualCost : (phiAnnualCost > 0 ? phiAnnualCost : PHI_ESTIMATES[phiTier]);
        const phiWithLhc = phiPremium * (1 + lhcLoading);
        const costWithoutPhi = levyResult.amount + mlsResult.amount;
        const costWithPhi = levyResult.amount + phiWithLhc;

        // === Display results ===
        document.getElementById('result-levy').textContent = formatCurrency(levyResult.amount);
        document.getElementById('result-levy-detail').textContent = levyResult.detail;

        document.getElementById('result-mls').textContent = formatCurrency(mlsResult.amount);
        document.getElementById('result-mls-detail').textContent = mlsResult.detail;

        document.getElementById('result-total').textContent = formatCurrency(totalMedicareCosts);
        document.getElementById('result-total-detail').textContent =
            'Levy' + (mlsResult.amount > 0 ? ' + MLS' : '') + ' combined';

        document.getElementById('result-lhc').textContent = (lhcLoading * 100).toFixed(0) + '%';
        document.getElementById('result-lhc-detail').textContent =
            lhcLoading > 0
                ? yearsWithoutPhi + ' year(s) loading on PHI premiums'
                : 'No LHC loading applies';

        // Comparison
        document.getElementById('compare-no-phi').textContent = formatCurrency(costWithoutPhi);
        document.getElementById('compare-with-phi').textContent = formatCurrency(costWithPhi);

        const savings = costWithoutPhi - costWithPhi;
        const verdictEl = document.getElementById('compare-verdict');
        const verdictDetailEl = document.getElementById('compare-verdict-detail');

        if (mlsResult.amount === 0) {
            verdictEl.textContent = 'No MLS';
            verdictEl.style.color = '';
            verdictDetailEl.textContent = 'You are not liable for MLS at this income level.';
        } else if (savings > 0) {
            verdictEl.textContent = 'PHI saves ' + formatCurrency(savings);
            verdictEl.style.color = 'var(--success)';
            verdictDetailEl.textContent = 'Private health insurance is cheaper than paying the MLS.';
        } else if (savings < 0) {
            verdictEl.textContent = 'MLS saves ' + formatCurrency(Math.abs(savings));
            verdictEl.style.color = 'var(--warning)';
            verdictDetailEl.textContent = 'Paying the MLS is cheaper than PHI premiums.';
        } else {
            verdictEl.textContent = 'Break even';
            verdictEl.style.color = '';
            verdictDetailEl.textContent = 'Costs are roughly equal either way.';
        }

        resultsSection.style.display = 'block';
        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function calculateMedicareLevy(income, familyStatus, dependents) {
        if (income <= 0) {
            return { amount: 0, detail: 'No income — no levy applies.' };
        }

        let threshold = LOW_INCOME_THRESHOLD[familyStatus];
        if (familyStatus === 'family') {
            threshold += FAMILY_CHILD_ADDITION * dependents;
        }

        const shadeInUpper = getShadeInUpperLimit(threshold);

        if (income <= threshold) {
            return { amount: 0, detail: 'Below the low-income threshold (' + formatCurrency(threshold) + ').' };
        }

        if (income <= shadeInUpper) {
            const levy = (income - threshold) * SHADE_IN_RATE;
            return {
                amount: levy,
                detail: 'Shade-in rate: 10% of income above ' + formatCurrency(threshold) + '.'
            };
        }

        const levy = income * MEDICARE_LEVY_RATE;
        return {
            amount: levy,
            detail: 'Standard rate: 2% of taxable income.'
        };
    }

    function calculateMLS(income, familyStatus, hasPhi) {
        if (hasPhi) {
            return { amount: 0, detail: 'No MLS — you hold private health insurance.' };
        }

        const brackets = MLS_THRESHOLDS[familyStatus];

        for (let i = 0; i < brackets.length; i++) {
            const b = brackets[i];
            if (income >= b.min && income <= b.max) {
                if (b.rate === 0) {
                    return { amount: 0, detail: 'Income is below the MLS threshold.' };
                }
                const mls = income * b.rate;
                return {
                    amount: mls,
                    detail: 'MLS rate: ' + (b.rate * 100).toFixed(2) + '% (no PHI).'
                };
            }
        }

        return { amount: 0, detail: '' };
    }

    function calculateLHCLoading(yearsWithoutPhi) {
        if (yearsWithoutPhi <= 0) return 0;
        const loading = yearsWithoutPhi * LHC_LOADING_RATE;
        return Math.min(loading, LHC_LOADING_CAP);
    }
})();
