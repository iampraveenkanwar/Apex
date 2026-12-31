export type CalcOperator = '+' | '-' | '*' | '/';

export interface CalculatorState {
  readonly display: string;
  readonly previousValue: number | null;
  readonly operator: CalcOperator | null;
  readonly waitingForOperand: boolean;
  readonly armed: boolean;
  readonly forced: boolean;
  readonly expressionHint: string;
}

export function createInitialCalculatorState(): CalculatorState {
  return {
    display: '0',
    previousValue: null,
    operator: null,
    waitingForOperand: false,
    armed: false,
    forced: false,
    expressionHint: '',
  };
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return 'Error';
  }
  const rounded = Math.round(value * 1e9) / 1e9;
  const str = String(rounded);
  if (str.length > 11) {
    return rounded.toPrecision(7).replace(/\.?0+$/, '');
  }
  return str;
}

export function formatForceTarget(
  targetNumber: number,
  lockDecimals: boolean,
): string {
  const safe = Number.isFinite(targetNumber) ? targetNumber : 0;
  const finalVal = lockDecimals ? Math.round(safe) : safe;
  return formatCalcNumber(finalVal);
}

function applyOperator(a: number, b: number, op: CalcOperator): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return b === 0 ? NaN : a / b;
  }
}

export function inputDigit(
  state: CalculatorState,
  digit: string,
): CalculatorState {
  if (!/^[0-9]$/.test(digit)) {
    return state;
  }
  if (state.waitingForOperand || state.forced) {
    return {
      ...state,
      display: digit,
      waitingForOperand: false,
      forced: false,
    };
  }
  if (state.display === '0') {
    return { ...state, display: digit };
  }
  if (state.display.replace('-', '').replace('.', '').length >= 9) {
    return state;
  }
  return {
    ...state,
    display: `${state.display}${digit}`,
  };
}

export function inputDecimal(state: CalculatorState): CalculatorState {
  if (state.waitingForOperand || state.forced) {
    return {
      ...state,
      display: '0.',
      waitingForOperand: false,
      forced: false,
    };
  }
  if (state.display.includes('.')) {
    return state;
  }
  return {
    ...state,
    display: `${state.display}.`,
  };
}

export function toggleSign(state: CalculatorState): CalculatorState {
  const num = Number(state.display);
  if (!Number.isFinite(num) || num === 0) {
    return state;
  }
  return {
    ...state,
    display: formatCalcNumber(-num),
  };
}

export function inputPercent(state: CalculatorState): CalculatorState {
  const num = Number(state.display);
  if (!Number.isFinite(num)) {
    return state;
  }
  return {
    ...state,
    display: formatCalcNumber(num / 100),
  };
}

export function chooseOperator(
  state: CalculatorState,
  nextOp: CalcOperator,
): CalculatorState {
  const current = Number(state.display);
  if (!Number.isFinite(current)) {
    return state;
  }

  if (state.previousValue !== null && state.operator && !state.waitingForOperand) {
    const computed = applyOperator(state.previousValue, current, state.operator);
    const formatted = formatCalcNumber(computed);
    return {
      ...state,
      display: formatted,
      previousValue: Number.isFinite(computed) ? computed : null,
      operator: nextOp,
      waitingForOperand: true,
      forced: false,
      expressionHint: `${formatted} ${nextOp}`,
    };
  }

  return {
    ...state,
    previousValue: current,
    operator: nextOp,
    waitingForOperand: true,
    forced: false,
    expressionHint: `${formatCalcNumber(current)} ${nextOp}`,
  };
}

export function evaluateEquals(
  state: CalculatorState,
  targetNumber: number,
  lockDecimals: boolean,
): CalculatorState {
  if (state.armed) {
    const forcedStr = formatForceTarget(targetNumber, lockDecimals);
    return {
      ...state,
      display: forcedStr,
      previousValue: null,
      operator: null,
      waitingForOperand: true,
      armed: false,
      forced: true,
      expressionHint: '',
    };
  }

  if (state.previousValue !== null && state.operator) {
    const current = Number(state.display);
    const computed = applyOperator(state.previousValue, current, state.operator);
    return {
      ...state,
      display: formatCalcNumber(computed),
      previousValue: null,
      operator: null,
      waitingForOperand: true,
      forced: false,
      expressionHint: '',
    };
  }

  return {
    ...state,
    waitingForOperand: true,
    expressionHint: '',
  };
}

export function clearCalculator(): CalculatorState {
  return createInitialCalculatorState();
}

export function armCalculatorForce(state: CalculatorState): CalculatorState {
  return {
    ...state,
    armed: true,
    forced: false,
  };
}

export function disarmCalculatorForce(state: CalculatorState): CalculatorState {
  return {
    ...state,
    armed: false,
  };
}

export function revealCalculatorForceNow(
  state: CalculatorState,
  targetNumber: number,
  lockDecimals: boolean,
): CalculatorState {
  return {
    ...state,
    display: formatForceTarget(targetNumber, lockDecimals),
    previousValue: null,
    operator: null,
    waitingForOperand: true,
    armed: false,
    forced: true,
    expressionHint: '',
  };
}
