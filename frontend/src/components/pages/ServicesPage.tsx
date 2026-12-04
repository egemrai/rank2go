import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { Service as ServiceModel } from "../../models/service";
import * as OffersApi from "../../network/offers_api";
import { Container } from "react-bootstrap";
import Service from "../Service";
import style from "../../styles/Catalog.module.css";

const ServicesPage = () => {
    const { category } = useParams<{ category: string }>();
    if (!category) return <Navigate to="/category" replace />;
    return <CategoryServices key={category} category={category} />;
};

const CategoryServices = ({ category }: { category: string }) => {
    const [services, setServices] = useState<ServiceModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        const previousBackground = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";
        setServices([]);
        setLoading(true);
        setError("");
        async function load() {
            try {
                const fetchedServices = await OffersApi.fetchServices(category);
                if (active) setServices(fetchedServices);
            } catch (err) {
                if (active) setError(err instanceof Error ? err.message : "Hizmetler yüklenemedi.");
            } finally {
                if (active) setLoading(false);
            }
        }
        void load();
        return () => {
            active = false;
            document.body.style.backgroundColor = previousBackground;
        };
    }, [category]);

    return <Container className={style.page}>
        <h1 className={style.title}>{category} services</h1>
        {loading ? <p role="status">Hizmetler yükleniyor...</p>
            : error ? <p role="alert">{error}</p>
            : services.length > 0 ? <div className={style.serviceGrid}>
                {services.map(service => <Service key={service._id} service={service} />)}
            </div> : <p>Bu kategoriye ait hizmet bulunamadı.</p>}
    </Container>;
};

export default ServicesPage;
