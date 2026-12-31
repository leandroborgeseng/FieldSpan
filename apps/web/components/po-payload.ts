import {parseLocaleNumber,type AppLocale} from '@fieldspan/i18n';

export type PoPayloadErrors={
  invalidNumber:string;
  required?:string;
};

const enErrors:PoPayloadErrors={
  invalidNumber:'Enter a valid number.',
};

/**
 * Purchase-order create payload.
 * Always includes receivedQty (default 0) so the API schema is satisfied.
 * Quantity / unitCost / receivedQty go through parseLocaleNumber.
 */
export function buildPurchaseOrderCreatePayload(
  values:Record<string,unknown>,
  locale:AppLocale='en',
  errors:PoPayloadErrors=enErrors,
):Record<string,unknown>{
  const num=(v:unknown,fallback?:number)=>{
    if(v===''||v===null||v===undefined){
      if(fallback!==undefined)return fallback;
      throw new Error(errors.invalidNumber);
    }
    const n=parseLocaleNumber(v,locale);
    if(n===null)throw new Error(errors.invalidNumber);
    return n;
  };
  return {
    projectId:values.projectId??null,
    supplierId:values.supplierId??null,
    materialId:values.materialId??null,
    costCodeId:values.costCodeId===''?null:values.costCodeId??null,
    requiredDate:values.requiredDate??null,
    quantity:num(values.quantity),
    unitCost:num(values.unitCost),
    receivedQty:num(values.receivedQty,0),
    notes:values.notes===''?null:values.notes??null,
  };
}

/** Parse cumulative received quantity for PART_RECEIVED / RECEIVED transitions. */
export function parseReceivedQty(raw:unknown,locale:AppLocale='en'):number|null{
  return parseLocaleNumber(raw,locale);
}
