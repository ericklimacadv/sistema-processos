// Production build replacement. No demo data, users, or authentication.
export const isDemo=false;
export async function demoApi<T>(_path:string,_body?:object):Promise<T>{throw new Error('Demonstração indisponível.');}
export function demoAudit(..._args:unknown[]):void{throw new Error('Demonstração indisponível.');}
