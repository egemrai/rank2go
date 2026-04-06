
import express from "express";
import * as elasticSearchController from "../controllers/elasticSearchC"

const router =  express.Router()

// ES ayakta mı? Basic ping + cluster info

//SİSTEM İÇİNDE OLAN REQUESTLER

router.get('/ping',elasticSearchController.elasticSearchPingTest)

router.post('/bulkIndexOffers',elasticSearchController.bulkIndexOffers)

router.post('/bulkIndexUsers',elasticSearchController.bulkIndexUsers)

router.get('/getElasticSearchAllOffers',elasticSearchController.getElasticSearchAllOffers)

router.get('/getElasticSearchAllUsers',elasticSearchController.getElasticSearchAllUsers)

router.get('/getElasticSearchOffersCount',elasticSearchController.getElasticSearchOffersCount)
router.get('/ESDeleteIndex',elasticSearchController.ESDeleteIndex)

//FRONTENDDEN GELEN REQUESTLER

router.post('/elasticSearchDeleteOffer',elasticSearchController.elasticSearchDeleteOffer)





router.get('/getOffersViaElasticSearch',elasticSearchController.getOffersViaElasticSearch)

router.get('/getAdminPanelDataViaElasticSearch',elasticSearchController.getAdminPanelDataViaElasticSearch)

export default router