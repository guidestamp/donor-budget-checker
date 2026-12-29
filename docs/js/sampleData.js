export const SAMPLE_CONFIG = {
  currency: 'USD',
  grantCeiling: 110000,
  overheadLimitPct: 10,
};

export const SAMPLE_FILENAME = 'sample-grant-budget.csv';

export const SAMPLE_CSV = `code,category,description,type,unit,quantity,months,unit cost,total
1.1,Staff,Project manager,direct,person,1,12,2400,28800
1.2,Staff,Finance officer (half time),direct,person,0.5,12,1500,9000
1.3,Staff,Field officers,direct,person,3,12,800,28800
2.1,Activities,Training workshops,direct,event,6,1,1500,9000
2.2,Activities,Training materials,direct,set,200,1,15,3500
3.1,Travel,Vehicle rental,direct,vehicle,1,12,500,6000
3.2,Travel,Miscellaneous,direct,lump sum,1,1,2500,2500
3.3,Travel,Vehicle rental,direct,vehicle,1,12,500,6000
4.1,Operations,Staff entertainment,direct,event,4,1,250,1000
4.2,Operations,Head office rent share,direct,month,1,12,450,5400
5.1,Overhead,Overhead,overhead,,,,,11111
,,GRAND TOTAL,,,,,,111211`;

export const TEMPLATE_HEADERS = [
  'code',
  'category',
  'description',
  'type',
  'unit',
  'quantity',
  'months',
  'unit cost',
  'total',
];

export const TEMPLATE_EXAMPLE_ROWS = [];
