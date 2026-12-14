export function paginate<T>(rows:T[],requested:number,size:number){
 const pageSize=Number.isSafeInteger(size)&&size>0?Math.min(size,100):30;
 const total=rows.length,pages=Math.max(1,Math.ceil(total/pageSize));
 const page=Math.min(pages,Math.max(1,Number.isSafeInteger(requested)?requested:1));
 const offset=(page-1)*pageSize;
 return {page,pages,total,first:total?offset+1:0,last:Math.min(offset+pageSize,total),rows:rows.slice(offset,offset+pageSize)};
}
