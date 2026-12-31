import {DEFAULT_LOCALE,resolveActiveLocale,translate,translatePlural,type AppLocale} from '@fieldspan/i18n';
import type {Actor} from './security';

/** Active locale for API output (errors, PDF, CSV). Disabled locales (e.g. fr-CA) → en. */
export function actorLocale(actor:Actor|null|undefined,queryLocale?:string|null):AppLocale{
  if(queryLocale!=null&&queryLocale!=='')return resolveActiveLocale(queryLocale);
  if(actor?.locale!=null&&actor.locale!=='')return resolveActiveLocale(actor.locale);
  return DEFAULT_LOCALE;
}

export function t(locale:AppLocale,key:string,vars?:Record<string,string|number>){
  return translate(locale,key,vars);
}

export function tp(locale:AppLocale,baseKey:string,n:number,vars?:Record<string,string|number>){
  return translatePlural(locale,baseKey,n,vars);
}

export function dailyLogPdfLabels(locale:AppLocale){
  return {
    title:t(locale,'pdf.dailyLog.title'),
    date:t(locale,'pdf.dailyLog.date'),
    status:t(locale,'pdf.dailyLog.status'),
    author:t(locale,'pdf.dailyLog.author'),
    weather:t(locale,'pdf.dailyLog.weather'),
    labour:t(locale,'pdf.dailyLog.labour'),
    labourNone:t(locale,'pdf.dailyLog.labourNone'),
    labourNotes:t(locale,'pdf.dailyLog.labourNotes'),
    activities:t(locale,'pdf.dailyLog.activities'),
    equipment:t(locale,'pdf.dailyLog.equipment'),
    materials:t(locale,'pdf.dailyLog.materials'),
    occurrences:t(locale,'pdf.dailyLog.occurrences'),
    impact:t(locale,'pdf.dailyLog.impact'),
    visitors:t(locale,'pdf.dailyLog.visitors'),
    photos:t(locale,'pdf.dailyLog.photos'),
    photosNone:t(locale,'pdf.dailyLog.photosNone'),
    signature:t(locale,'pdf.dailyLog.signature'),
    closedAt:t(locale,'pdf.dailyLog.closedAt'),
    none:t(locale,'pdf.dailyLog.none'),
  };
}

export function changeOrderPdfLabels(locale:AppLocale,coNumber:string,scheduleImpactDays=0){
  return {
    title:t(locale,'pdf.co.title',{number:coNumber}),
    titleLabel:t(locale,'pdf.co.titleLabel'),
    status:t(locale,'pdf.co.status'),
    author:t(locale,'pdf.co.author'),
    schedule:t(locale,'pdf.co.schedule'),
    days:tp(locale,'pdf.co.days',Number(scheduleImpactDays)||0),
    description:t(locale,'pdf.co.description'),
    lines:t(locale,'pdf.co.lines'),
    cost:t(locale,'pdf.co.cost'),
    price:t(locale,'pdf.co.price'),
    costTotal:t(locale,'pdf.co.costTotal'),
    priceTotal:t(locale,'pdf.co.priceTotal'),
    decision:t(locale,'pdf.co.decision'),
  };
}

export function jobCostCsvHeaders(locale:AppLocale){
  return [
    t(locale,'csv.costCode'),
    t(locale,'csv.description'),
    t(locale,'csv.category'),
    t(locale,'csv.budgeted'),
    t(locale,'csv.coImpact'),
    t(locale,'csv.revised'),
    t(locale,'csv.committed'),
    t(locale,'csv.actual'),
    t(locale,'csv.remaining'),
    t(locale,'csv.consumed'),
    t(locale,'csv.alert'),
    t(locale,'csv.projected'),
  ];
}

export function payrollCsvHeaders(locale:AppLocale){
  return [
    t(locale,'csv.date'),
    t(locale,'csv.worker'),
    t(locale,'csv.project'),
    t(locale,'csv.payMode'),
    t(locale,'csv.hours'),
    t(locale,'csv.pieceQty'),
    t(locale,'csv.rate'),
    t(locale,'csv.gross'),
  ];
}
