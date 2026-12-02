import express from "express";
import * as elasticSearchController from "../controllers/elasticSearchC";
import { requireAdmin } from "../middleWare/requireAdmin";

const router = express.Router();

// Herkese açık ilan araması
router.get(
    "/getOffersViaElasticSearch",
    elasticSearchController.getOffersViaElasticSearch
);

// Aşağıdaki bütün işlemler admin yetkisi gerektirir.
router.use(requireAdmin);

router.get("/ping", elasticSearchController.elasticSearchPingTest);

router.post("/bulkIndexOffers", elasticSearchController.bulkIndexOffers);
router.post("/bulkIndexUsers", elasticSearchController.bulkIndexUsers);

router.get(
    "/getElasticSearchAllOffers",
    elasticSearchController.getElasticSearchAllOffers
);

router.get(
    "/getElasticSearchAllUsers",
    elasticSearchController.getElasticSearchAllUsers
);

router.get(
    "/getElasticSearchOffersCount",
    elasticSearchController.getElasticSearchOffersCount
);

router.get("/ESDeleteIndex", elasticSearchController.ESDeleteIndex);

router.post(
    "/elasticSearchDeleteOffer",
    elasticSearchController.elasticSearchDeleteOffer
);

router.get(
    "/getAdminPanelDataViaElasticSearch",
    elasticSearchController.getAdminPanelDataViaElasticSearch
);

export default router;
