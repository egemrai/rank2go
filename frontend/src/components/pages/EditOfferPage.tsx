import { Container } from "react-bootstrap";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import OfferForm from "../serviceForms/OfferForm";
import { useSelector } from "react-redux";
import { RootState } from "../../store/store";
import { OfferSmall } from "../../models/offerSmall";
import { useEffect } from "react";
import { toast } from "react-toastify";

const EditOfferPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const offer = (location.state as { offer?: OfferSmall } | null)?.offer;
    const user = useSelector((state: RootState) => state.user.user);

    useEffect(() => {
        if (user && offer && user._id !== offer.sellerId && user.role !== "admin") {
            toast.error("no access for this offer");
            navigate("/manageOffer", { replace: true });
        }
    }, [user, offer, navigate]);

    if (!offer || typeof offer._id !== "string" || !offer._id.trim() ||
        typeof offer.categoryName !== "string" || !offer.categoryName ||
        typeof offer.serviceName !== "string" || !offer.serviceName.startsWith(offer.categoryName) ||
        offer.serviceName.length === offer.categoryName.length) {
        return <Navigate to="/manageOffer" replace />;
    }
    if (user && user._id !== offer.sellerId && user.role !== "admin") return null;

    return <Container>
        <br />
        <OfferForm key={offer._id + ":" + offer.serviceName} offer={offer} categoryName={offer.categoryName}
            serviceName={offer.serviceName.slice(offer.categoryName.length)} />
    </Container>;
};

export default EditOfferPage;
