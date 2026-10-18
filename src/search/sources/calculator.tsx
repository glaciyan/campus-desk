import { t } from '../../i18n';
import { evaluate, formatNumber } from '../calc';
import { answerSource } from './answer';

/** Quick answer: `1+1` shows `= 2` inline in the bar; Enter copies the result. */
export const calculatorSource = answerSource('calculator', () => t('src.calculator'), 'calculator', (ctx) => {
  const value = evaluate(ctx.query);
  return value === null ? null : formatNumber(value);
});
