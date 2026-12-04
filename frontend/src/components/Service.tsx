import { useState } from "react";
import { Service as ServiceModel, ServiceType } from "../models/service";
import { Link } from "react-router-dom";
import { FiHeadphones, FiHexagon, FiTrendingUp, FiUser } from "react-icons/fi";
import cardStyle from "../styles/HomeCategories.module.css";
import style from "../styles/Service.module.css";

// Every game shares the same image for each service type.
const SERVICE_VISUALS = {
    currency: { image: "/images/services/service_currency.png", icon: FiHexagon },
    boost: { image: "/images/services/service_boost.png", icon: FiTrendingUp },
    account: { image: "/images/services/service_account.png", icon: FiUser },
    coach: { image: "/images/services/service_coach.png", icon: FiHeadphones },
};

function getServiceType(service: ServiceModel): ServiceType | undefined {
    if (service.serviceType) return service.serviceType;

    // Legacy records do not have serviceType yet.
    const name = service.serviceName.trim().toLowerCase().replace(/[\s_-]+/g, "");
    switch (name) {
        case "rp":
        case "vp":
        case "gb":
        case "goldbar":
        case "goldbars":
        case "currency":
        case "ingamecurrency":
        case "credits":
        case "coins":
            return "currency";
        case "boost":
        case "boosting":
            return "boost";
        case "account":
        case "accounts":
            return "account";
        case "coach":
        case "coaching":
            return "coach";
        default:
            return undefined;
    }
}

interface ServiceProps {
    service: ServiceModel;
}

const Service = ({ service }: ServiceProps) => {
    const [failedImage, setFailedImage] = useState<string>();
    const { categoryName, serviceName } = service;
    const type = getServiceType(service);
    const visual = type ? SERVICE_VISUALS[type] : undefined;
    const Icon = visual?.icon ?? FiHexagon;

    return (
        <Link
            to={`/category/${encodeURIComponent(categoryName)}/${encodeURIComponent(serviceName)}`}
            className={`${cardStyle.card} ${cardStyle.imageCard} ${style.card}`}
        >
            <span className={style.placeholder} aria-hidden="true">
                <Icon />
            </span>
            {visual?.image && failedImage !== visual.image && (
                <img
                    className={cardStyle.categoryImage}
                    src={`${process.env.PUBLIC_URL}${visual.image}`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedImage(visual.image)}
                />
            )}
            <span className={cardStyle.categoryName}>{serviceName}</span>
        </Link>
    );
};

export default Service;
