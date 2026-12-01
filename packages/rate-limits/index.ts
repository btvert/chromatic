// Strict shared form parsing: never silently coerce empty or fractional fields.
export function integerField(value:unknown,min:number,max:number):number{
 if(typeof value!=='string'||!/^\d+$/.test(value))throw new Error('Invalid numeric limit');
 const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error('Limit outside permitted range');return n;
}
