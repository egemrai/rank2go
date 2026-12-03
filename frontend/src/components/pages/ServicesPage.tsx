import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { Service as ServiceModel } from "../../models/service";
import * as OffersApi from "../../network/offers_api";
import { Col, Container, Row } from "react-bootstrap";
import Service from "../Service";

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
        return () => { active = false; };
    }, [category]);

    return <Container>
        {loading ? <p role="status">Hizmetler yükleniyor...</p>
            : error ? <p role="alert">{error}</p>
            : services.length > 0 ? <Row sm={1} md={2} xl={3}>
                {services.map(service => <Col key={service._id}><Service service={service} /></Col>)}
            </Row> : <p>Bu kategoriye ait hizmet bulunamadı.</p>}
        <p>{category} services</p>
    </Container>;
};

export default ServicesPage;
