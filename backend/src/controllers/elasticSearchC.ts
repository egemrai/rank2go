/* eslint-disable @typescript-eslint/no-explicit-any */
import { RequestHandler } from "express"
import { elasticSearchClient } from "../elasticSearch/client";
// import { reindexLolToES } from "../elasticSearch/offer/reindexLolToES";
import createHttpError from "http-errors";
import logger from "../logger";
import { indexOffers } from "../elasticSearch/offer/indexDoc";
import { redisClient } from "../redis/client";
import { indexUsers } from "../elasticSearch/user/indexDoc";
import { sortTable } from "../utils/sortTable";

export const isObject = (value:any) => {  
        return (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            ("min" in value || "max" in value)
        )
    }



//#region SİSTEM
export const elasticSearchPingTest:RequestHandler = async(req,res,next)=>{
    try {
        // ES 8.x: ping() boolean döner
    const ok = await elasticSearchClient.ping()
    const info = await elasticSearchClient.info()

     res.json({
      ok,
      clusterName: info.cluster_name,
      clusterUuid: info.cluster_uuid,
      version: info.version?.number,
      tagline: info.tagline,
    })
    } catch (error) {
        next(error)
    }

}

interface ESDeleteOfferBody{
    offerId: string
}
//POSTMAN ile manuel ES eleman silme fonksiyonu
export const elasticSearchDeleteOffer:RequestHandler<unknown,unknown,ESDeleteOfferBody,unknown> = async(req,res,next)=>{
    try {
        const offerId = req.body.offerId
        if(!offerId) throw createHttpError(500,'ES del offer crash')

        elasticSearchClient.delete({
            index:'offers',
            id:offerId
        })

        res.send(`offer deleted from ES offerId: ${offerId}`)

    } catch (error) {
        next(error)
    }
}

//backend->ES içindeki indexUsers fonksiyonunu requet ile çağırmak için 
export const bulkIndexUsers:RequestHandler = async(req,res,next) =>{
    console.log("bulkIndexUsers requeste girdi")
    try {
        const result = await indexUsers()
        res.json(result)
    } catch (error) {
        next(error)
    }
}

export const getElasticSearchAllUsers:RequestHandler = async(req,res,next)=>{

    try {
        const result = await elasticSearchClient.search({
            index: 'users',
            size: 100
        })
        res.json(result)
    } catch (error) {
        next(error)
    }
}


//backend->ES içindeki indexOffers fonksiyonunu requet ile çağırmak için
export const bulkIndexOffers:RequestHandler = async(req,res,next) =>{
    console.log("bulkIndexOffers requeste girdi")
    try {
        const result = await indexOffers()
        res.json(result)
    } catch (error) {
        next(error)
    }
}

export const getElasticSearchAllOffers:RequestHandler = async(req,res,next)=>{

    try {
        const result = await elasticSearchClient.search({
            index: 'offers',
            size: 100
        })
        res.json(result)
    } catch (error) {
        next(error)
    }
}

export const getElasticSearchOffersCount:RequestHandler = async(req,res,next)=>{

    try {
        const result = await elasticSearchClient.count({
            index: 'offers'
        })
        res.json(result)
    } catch (error) {
        next(error)
    }
}

interface ESDeleteIndexQuery{
    indexName: string
}
export const ESDeleteIndex:RequestHandler<unknown,unknown,unknown,ESDeleteIndexQuery> = async(req,res,next) =>{
    try {
        const index = req.query.indexName
        if(!index) createHttpError(400, 'ESDeleteIndex index yok')
        const result = await elasticSearchClient.count({
            index: 'offers'
        })
        res.json(result)
    } catch (error) {
        next(error)
    }
}

//#endregion






//#region FRONTEND

interface getOffersViaElasticSearchQuery{
    filter: string
    sort: string
    serviceName: string
    username: string
    page: number
}

export const getOffersViaElasticSearch:RequestHandler<unknown,unknown,unknown,getOffersViaElasticSearchQuery>= async(req,res,next)=>{
    let parsedFilter: any = {}

    if (typeof req.query.filter === "string" && req.query.filter.trim() !== "") {
    try {
        parsedFilter = JSON.parse(req.query.filter)
    } catch {
        throw createHttpError(400, "filter JSON formatı hatalı")
    }
    }
    
    const {searchInput:q, ...restOfFilter} = parsedFilter
    const sort = req.query.sort
    const serviceName= req.query.serviceName
    const username= req.query.username
    const page=   Math.max(
        1,
        Math.floor(Number(req.query.page)) || 1)  
    
    const limit = 4

    //CACHE KISMI
    const key = `offers:${serviceName}:${sort}`
    // && sort === 'Lowest price' alttaki if'e sort da eklenebilir sadece popüler sortları kullanmak için
    if(Object.keys(parsedFilter).length === 0  && page === 1 && !username){
        const cached = await redisClient.get(key)
        logger.info({cached},'cached get')

        if(cached){
            logger.info('res redisten geldi')
            res.status(200).json(JSON.parse(cached))
            return 
        }
        
    }
    
   
    const body = {
        index: "offers",
        from: (page - 1) * limit,
        size: limit,
        track_total_hits: true,
          sort: [
            { _score: "desc" },
          ] as any[],
        query: {
            bool: {
            must: [] as any[],
            filter: [{term:{'active': true},}] as any[]
            }
        }
    }

    try {
        if(!serviceName){
            throw createHttpError(404,"serviceName missing")
        }
        body.query.bool.filter.push({
                term:{
                    serviceName: serviceName
                },
            })

        if(username){
            body.query.bool.filter.push({
                    term:{
                        sellerUsername: username
                    },
                })
        }

        if(q && q.trim() !== '' ){
            body.query.bool.must.push({
                multi_match: {
                query: q,
                fields: ["title", "description"],
                },
            })
        }

        Object.entries(restOfFilter).forEach(([key,value]:[string,any])=>{
            if(value === undefined || value === null){
                return
            }
            else if(isObject(value)){
                if(Object.keys(value).length === 0) return
                
                const minMaxObject:{gte?:number, lte?:number} = {}
                if(value.min !== undefined && value.min !== '') minMaxObject.gte = value.min
                if(value.max !== undefined && value.max !== '') minMaxObject.lte = value.max
        
                if(Object.keys(minMaxObject).length >0){
                    body.query.bool.filter.push({
                        range:{
                            [key]: minMaxObject // {price: {gte : 10, lte: 20 }} şeklinde data örneği
                        },
                    })
                }

            }
            // else if(key.startsWith('max')){
            //     if(typeof value !== 'string') return
            //     if(value.trim() === '') return
            //     if (!/^\d+(\.\d+)?$/.test(value)) return
            //     const field = key.slice(3).toLowerCase()
            //     range = {...range,[field]: {...range[field], max: Number(value)}}
            // }
            else if(Array.isArray(value)){
                if(!(value.length>0)) return
                body.query.bool.filter.push({terms:{
                    [key]:value
                },})
            }
            else if(value === 'true' ||  value ==='false'){
                body.query.bool.filter.push({
                    term:{
                        [key]: value==='true'
                    },
                })
            } 
            else{
                body.query.bool.filter.push({
                    term:{
                        [key]: value
                    },
                })
            }
            
        })

        
        
        //SORT EKLEEM KISMI
        if(sort){
            const editedSort = sortTable[sort]
            body.sort.push(editedSort,)
        }


        const result = await elasticSearchClient.search(body) // düz filtrelenmiş ES datası

        const editedResult = result.hits.hits.map((offer)=>{  //ESden gelen datayı mongodan  gelmiş haline dönüştürüyorum, masaüstünde ss'i var açıklamalı. dosya  adı: getOffers Mongodan ESye geçiş aşaması
            const editedOffer = {...(offer._source as object),_id: offer._id }
            return(
            editedOffer
            )
        })
        
        let totalOfferCount: number

        if (typeof result.hits.total === "number") {
            totalOfferCount = result.hits.total
        } else {
            totalOfferCount = result.hits.total?.value ?? 0
        }

        //redis set
        if(Object.keys(parsedFilter).length === 0 && page === 1 && !username){
            
            const cached = await redisClient.set(key, JSON.stringify({
                offers: editedResult,
                totalOfferCount: totalOfferCount,
                limit: limit }),
                {
                expiration: {
                    type: "EX",
                    value: 60
                }}
            )

            logger.info({cached},'cached set')

        }

        // logger.info({
        //     offers: editedResult,
        //     totalOfferCount: totalOfferCount,
        //     limit: limit },'res')

        res.status(200).json({
            offers: editedResult,
            totalOfferCount: totalOfferCount,
            limit: limit })


        // logger.info({editedResult},'editedResult:')
        // logger.info({parsedFilter},'parsedFilter:')
        // logger.info({q},'searchInput:')
        // logger.info({restOfFilter},'filter:')
        // logger.debug({sort},'sort:')
        // logger.debug({bodysort :body.sort},'body.sort:')
        // logger.debug({ serviceName }, "serviceName")
        // logger.debug({ page }, "page")
        // logger.trace({ username }, "username")

        
    } catch (error) {
        next(error)
    }
}

interface getAdminPanelDataViaElasticSearchQuery{
    filter: string
    sort: string
    serviceName: string
    username: string
    page: number
    index: string
}

export const getAdminPanelDataViaElasticSearch:RequestHandler<unknown,unknown,unknown,getAdminPanelDataViaElasticSearchQuery>= async(req,res,next)=>{
    let parsedFilter: any = {}


    if (typeof req.query.filter === "string" && req.query.filter.trim() !== "") {
    try {
        parsedFilter = JSON.parse(req.query.filter)
    } catch {
        throw createHttpError(400, "filter JSON formatı hatalı")
    }
    }
    
    const {searchInput:q, ...restOfFilter} = parsedFilter

    const sort = req.query.sort
    const serviceName= req.query.serviceName
    const username= req.query.username
    const index = req.query.index
    const page=   Math.max(
        1,
        Math.floor(Number(req.query.page)) || 1)  
    
    const limit = 4

    if(!index)
        throw createHttpError(400, 'getOffersViaElasticSearch missing index')


    const filterFieldMap: Record<string,string[]> = {
        offers: ["title", "description", '_id'],
        users: ["username", '_id']
    }

    const filterField = filterFieldMap[index]

    if (!filterField) {
        throw createHttpError(400, 'Unsupported index')
    }
    
    const body = {
        index: index,
        from: (page - 1) * limit,
        size: limit,
        track_total_hits: true,
          sort: [
            { _score: "desc" },
          ] as any[],
        query: {
            bool: {
            must: [] as any[],
            filter: [] as any[]
            }
        }
    }

    try {
        if(index === 'offers'){   //users mongo collectionda active olmadığı için index offers gelirse filter'a active ekliyorum
            body.query.bool.filter.push({
                term:{
                    active: true
                }
            })
        }
        if(serviceName){
        body.query.bool.filter.push({
                term:{
                    serviceName: serviceName
                },
            })
        }

        if(username){
            body.query.bool.filter.push({
                    term:{
                        sellerUsername: username
                    },
                })
        }



        if(q && q.trim() !== '' ){
            body.query.bool.must.push({
                multi_match: {
                query: q,
                fields: filterField,
                },
            })
        }

        // if (q && q.trim() !== '') {
        //     body.query.bool.must.push({
        //         bool: {
        //             should: [
        //                 {
        //                     multi_match: {
        //                         query: q,
        //                         fields: filterField, // ["username"]
        //                     }
        //                 },
        //                 {
        //                     wildcard: {
        //                         _id: {
        //                             value: `*${q}*`
        //                         }
        //                     }
        //                 }
        //             ],
        //             minimum_should_match: 1
        //         }
        //     })
        // }


        Object.entries(restOfFilter).forEach(([key,value]:[string,any])=>{
            if(value === undefined || value === null){
                return
            }
            else if(isObject(value)){
                if(Object.keys(value).length === 0) return
                
                const minMaxObject:{gte?:number, lte?:number} = {}
                if(value.min !== undefined && value.min !== '') minMaxObject.gte = value.min
                if(value.max !== undefined && value.max !== '') minMaxObject.lte = value.max
        
                if(Object.keys(minMaxObject).length >0){
                    body.query.bool.filter.push({
                        range:{
                            [key]: minMaxObject // {price: {gte : 10, lte: 20 }} şeklinde data örneği
                        },
                    })
                }

            }
            
            else if(Array.isArray(value)){
                if(!(value.length>0)) return
                body.query.bool.filter.push({terms:{
                    [key]:value
                },})
            }
            else if(value === 'true' ||  value ==='false'){
                body.query.bool.filter.push({
                    term:{
                        [key]: value==='true'
                    },
                })
            } 
            else{
                body.query.bool.filter.push({
                    term:{
                        [key]: value
                    },
                })
            }
            
        })

        
        
        //SORT EKLEEM KISMI
        if(sort){
            const editedSort = sortTable[sort]
            body.sort.push(editedSort,)
        }
        
        
        const result = await elasticSearchClient.search(body) // düz filtrelenmiş ES datası

        const editedResult = result.hits.hits.map((eachData)=>{  //ESden gelen datayı mongodan  gelmiş haline dönüştürüyorum, masaüstünde ss'i var açıklamalı. dosya  adı: getOffers Mongodan ESye geçiş aşaması
            const editedData = {...(eachData._source as object),_id: eachData._id }
            return(
            editedData
            )
        })
        
        let totalDataCount: number

        if (typeof result.hits.total === "number") {
            totalDataCount = result.hits.total
        } else {
            totalDataCount = result.hits.total?.value ?? 0
        }

        console.log('totalPanelDataCount:',totalDataCount)
        console.log('panelData:',editedResult)


        res.status(200).json({
            panelData: editedResult,
            totalPanelDataCount: totalDataCount,
            limit: limit })

        
    } catch (error) {
        next(error)
    }
}

//#endregion










