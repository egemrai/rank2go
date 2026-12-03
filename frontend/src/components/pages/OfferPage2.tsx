import { Link, Navigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import * as OffersApi from "../../network/offers_api";
import { User } from "../../models/user";
import { OfferSmall } from "../../models/offerSmall";
import { recordOfferView } from "../../utils/browsingHistory";
import OfferPage from "./OfferPage1";

interface OfferPage2Props {
    user: User | null;
    socket: any;
}

const OfferPage2 = (props: OfferPage2Props) => {
    const location = useLocation();
    const params = new URLSearchParams(location.search);
    const offerId = params.get("_id");
    const serviceName = params.get("serviceName");
    if (!offerId?.trim() || !serviceName?.trim()) return <Navigate to="/category" replace />;
    return <OfferDetails key={serviceName + ":" + offerId} {...props} offerId={offerId} serviceName={serviceName} />;
};

const OfferDetails = ({ user, socket, offerId, serviceName }: OfferPage2Props & { offerId: string; serviceName: string }) => {
    const [offer, setOffer] = useState<OfferSmall | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const previousBackground = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";
        return () => { document.body.style.backgroundColor = previousBackground; };
    }, []);

    useEffect(() => {
        let active = true;
        setOffer(null);
        setLoading(true);
        setError("");
        async function load() {
            try {
                const fetchedOffer = await OffersApi.fetchOffer(serviceName, offerId);
                if (!fetchedOffer) throw new Error("İlan bulunamadı.");
                if (active) {
                    setOffer(fetchedOffer);
                    recordOfferView(fetchedOffer._id, fetchedOffer.serviceName);
                }
            } catch (err) {
                if (active) setError(err instanceof Error ? err.message : "İlan yüklenemedi.");
            } finally {
                if (active) setLoading(false);
            }
        }
        void load();
        return () => { active = false; };
    }, [offerId, serviceName]);

    if (loading) return <p role="status">İlan yükleniyor...</p>;
    if (error || !offer) return <div role="alert"><p>{error || "İlan bulunamadı."}</p><Link to="/category">Kategorilere dön</Link></div>;
    return <OfferPage socket={socket} offer={offer} user={user} />;
};

export default OfferPage2;
