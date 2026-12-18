import Storefront from "./storefront";
import { products, type Product } from "@/lib/products";
import { database } from "@/lib/server";
export const dynamic = "force-dynamic";
export default async function Page(){
 if(process.env.CATALOG_LIVE!=="true")return <Storefront products={products} live={false}/>;
 const sql=database();
 const data=await sql`SELECT id,name,category,size,description,brand,color,price,condition,image FROM products WHERE status='available' ORDER BY name`;
 return <Storefront products={data as Product[]} live/>;
}
