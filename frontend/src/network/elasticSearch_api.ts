import { getOffersReturnType } from "../components/pages/OffersPage"

async function fetchData(input: RequestInfo, init?: RequestInit) {
    const response = await fetch(input, init)
    if(response.ok){
        return response
    }
    else{
        let errorMessage = "Request failed"
        try {  
              const errorBody= await response.json()
              errorMessage= errorBody.error || errorMessage 
        } catch{
            // ignore json parse error
        }
        throw new Error(errorMessage)
    } 
}

//
export async function fetchOffersViaElasticSearch(serviceName:string, filter:string, sort:string, page:number, username?:string): Promise<getOffersReturnType> {
    const query = new URLSearchParams({ serviceName, filter, sort, page: String(page) });
    if (username) query.set("username", username);
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/elasticSearch/getOffersViaElasticSearch/?${query}`, { credentials: "include" });
    return response.json();
}

export async function fetchAdminPanelDataViaElasticSearch(filter:string, sort:string, page:number, index:string, serviceName?:string): Promise<getOffersReturnType> {
    const query = new URLSearchParams({ filter, sort, page: String(page), index });
    if (serviceName) query.set("serviceName", serviceName);
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/elasticSearch/getAdminPanelDataViaElasticSearch/?${query}`, { credentials: "include" });
    return response.json();
}
