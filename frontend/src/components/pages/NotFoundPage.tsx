import { Link } from "react-router-dom";

const NotFoundPage = () => {
    return (
        <main
            className="d-flex flex-column align-items-center justify-content-center text-center px-3 py-5"
            style={{ minHeight: "calc(100vh - 70px)", backgroundColor: "#FAFAFA", color: "#212529" }}
        >
            <p className="text-primary fw-bold mb-3" style={{ fontSize: "6rem", lineHeight: 1 }}>404</p>
            <h1 className="fs-3 mb-3">Sayfa bulunamadı</h1>
            <p className="text-secondary mb-4">Aradığın sayfa mevcut değil veya taşınmış olabilir.</p>
            <Link to="/" className="btn btn-primary">Ana sayfaya dön</Link>
        </main>
    );
};

export default NotFoundPage;
