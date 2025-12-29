/**
 * Copyright (c) 2025-2026 Quarry Systems (Brett Nye)
 * 
 * This file is part of MCG (Managed Cyclic Graph).
 * 
 * MCG is dual-licensed under:
 * 1. GNU Affero General Public License v3.0 (AGPL-3.0)
 *    See LICENSE-AGPL or https://www.gnu.org/licenses/agpl-3.0.html
 * 2. Commercial License
 *    See LICENSE-COMMERCIAL.md or contact licensing@quarry-systems.com
 * 
 * You may use this file under the terms of either license.
 * 
 * For commercial licensing inquiries:
 * Email: licensing@quarry-systems.com
 * Web: https://quarry-systems.com/license
 */

import { Ctx, Guard } from "../../core";

/**
 * Common guard presets for graph building
 * These are factory functions that create guard objects
 */
export class GuardPresets {
  /**
   * Guard that always passes
   * @example
   * ```ts
   * graph.guard('any', GuardPresets.any())
   * ```
   */
  static any<G = any, I = any>(): Guard<Ctx<G, I>> {
    return {
      id: 'g:any',
      evaluate: () => ({ ok: true })
    };
  }

  /**
   * Guard that checks if a nested field equals a specific value
   * @param path - Dot-notation path (e.g., 'data.user.role')
   * @param value - Expected value
   * @example
   * ```ts
   * graph.guard('isAdmin', GuardPresets.fieldEquals('data.user.role', 'admin'))
   * ```
   */
  static fieldEquals<G = any, I = any>(path: string, value: any): Guard<Ctx<G, I>> {
    return {
      id: `g:${path}==${JSON.stringify(value)}`,
      evaluate: (ctx) => ({
        ok: getNestedValue(ctx, path) === value
      })
    };
  }

  /**
   * Guard that checks if a nested field exists (is not undefined)
   * @param path - Dot-notation path (e.g., 'data.user.email')
   * @example
   * ```ts
   * graph.guard('hasEmail', GuardPresets.fieldExists('data.user.email'))
   * ```
   */
  static fieldExists<G = any, I = any>(path: string): Guard<Ctx<G, I>> {
    return {
      id: `g:exists:${path}`,
      evaluate: (ctx) => ({
        ok: getNestedValue(ctx, path) !== undefined
      })
    };
  }

  /**
   * Guard that checks if a nested field is truthy
   * @param path - Dot-notation path (e.g., 'data.terms.accepted')
   * @example
   * ```ts
   * graph.guard('termsAccepted', GuardPresets.fieldTruthy('data.terms.accepted'))
   * ```
   */
  static fieldTruthy<G = any, I = any>(path: string): Guard<Ctx<G, I>> {
    return {
      id: `g:truthy:${path}`,
      evaluate: (ctx) => ({
        ok: !!getNestedValue(ctx, path)
      })
    };
  }

  /**
   * Guard that checks if all specified nodes are complete
   * @param nodeIds - Array of node IDs to check
   * @param fieldName - Field name to check (default: 'complete')
   * @example
   * ```ts
   * graph.guard('allStepsComplete', GuardPresets.allComplete(['step1', 'step2', 'step3']))
   * ```
   */
  static allComplete<G = any, I = any>(nodeIds: string[], fieldName: string = 'complete'): Guard<Ctx<G, I>> {
    return {
      id: `g:allComplete:${nodeIds.join(',')}`,
      evaluate: (ctx) => {
        for (const nodeId of nodeIds) {
          const value = (ctx.data as any)?.[nodeId]?.[fieldName];
          if (!value) {
            return { ok: false, reason: `${nodeId}.${fieldName} incomplete` };
          }
        }
        return { ok: true };
      }
    };
  }

  /**
   * Guard that checks if any of the specified nodes are complete
   * @param nodeIds - Array of node IDs to check
   * @param fieldName - Field name to check (default: 'complete')
   * @example
   * ```ts
   * graph.guard('anyStepComplete', GuardPresets.anyComplete(['option1', 'option2']))
   * ```
   */
  static anyComplete<G = any, I = any>(nodeIds: string[], fieldName: string = 'complete'): Guard<Ctx<G, I>> {
    return {
      id: `g:anyComplete:${nodeIds.join(',')}`,
      evaluate: (ctx) => {
        for (const nodeId of nodeIds) {
          const value = (ctx.data as any)?.[nodeId]?.[fieldName];
          if (value) return { ok: true };
        }
        return { ok: false, reason: `None of [${nodeIds.join(', ')}] are complete` };
      }
    };
  }

  /**
   * Guard that checks if a numeric field meets a threshold
   * @param path - Dot-notation path to numeric field
   * @param operator - Comparison operator
   * @param threshold - Threshold value
   * @example
   * ```ts
   * graph.guard('highScore', GuardPresets.numericCompare('data.score', '>=', 80))
   * ```
   */
  static numericCompare<G = any, I = any>(
    path: string, 
    operator: '>' | '>=' | '<' | '<=' | '==' | '!=',
    threshold: number
  ): Guard<Ctx<G, I>> {
    return {
      id: `g:${path}${operator}${threshold}`,
      evaluate: (ctx) => {
        const value = getNestedValue(ctx, path);
        if (typeof value !== 'number') {
          return { ok: false, reason: `${path} is not a number` };
        }
        
        let ok = false;
        switch (operator) {
          case '>': ok = value > threshold; break;
          case '>=': ok = value >= threshold; break;
          case '<': ok = value < threshold; break;
          case '<=': ok = value <= threshold; break;
          case '==': ok = value === threshold; break;
          case '!=': ok = value !== threshold; break;
        }
        
        return { ok };
      }
    };
  }

  /**
   * Guard that inverts another guard
   * @param guard - Guard to invert
   * @example
   * ```ts
   * graph.guard('notComplete', GuardPresets.not(GuardPresets.fieldTruthy('data.complete')))
   * ```
   */
  static not<G = any, I = any>(guard: Guard<Ctx<G, I>>): Guard<Ctx<G, I>> {
    return {
      id: `g:not:${guard.id}`,
      evaluate: async (ctx) => {
        const result = await guard.evaluate(ctx);
        return { ok: !result.ok, reason: result.ok ? 'Inverted: was true' : undefined };
      }
    };
  }

  /**
   * Guard that combines multiple guards with AND logic
   * @param guards - Guards to combine
   * @example
   * ```ts
   * graph.guard('validUser', GuardPresets.and([
   *   GuardPresets.fieldExists('data.user.email'),
   *   GuardPresets.fieldTruthy('data.user.verified')
   * ]))
   * ```
   */
  static and<G = any, I = any>(guards: Guard<Ctx<G, I>>[]): Guard<Ctx<G, I>> {
    return {
      id: `g:and:[${guards.map(g => g.id).join(',')}]`,
      evaluate: async (ctx) => {
        for (const guard of guards) {
          const result = await guard.evaluate(ctx);
          if (!result.ok) return result;
        }
        return { ok: true };
      }
    };
  }

  /**
   * Guard that combines multiple guards with OR logic
   * @param guards - Guards to combine
   * @example
   * ```ts
   * graph.guard('hasAnyContact', GuardPresets.or([
   *   GuardPresets.fieldExists('data.user.email'),
   *   GuardPresets.fieldExists('data.user.phone')
   * ]))
   * ```
   */
  static or<G = any, I = any>(guards: Guard<Ctx<G, I>>[]): Guard<Ctx<G, I>> {
    return {
      id: `g:or:[${guards.map(g => g.id).join(',')}]`,
      evaluate: async (ctx) => {
        const reasons: string[] = [];
        for (const guard of guards) {
          const result = await guard.evaluate(ctx);
          if (result.ok) return { ok: true };
          if (result.reason) reasons.push(result.reason);
        }
        return { ok: false, reason: `All failed: ${reasons.join('; ')}` };
      }
    };
  }
}

/**
 * Helper function to get nested value from object using dot notation
 */
function getNestedValue(obj: any, path: string): any {
  return path.split('.').reduce((curr, key) => curr?.[key], obj);
}
