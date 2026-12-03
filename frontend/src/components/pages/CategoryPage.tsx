import { useEffect, useState } from "react";
import { Category as CategoryModel } from "../../models/category";
import * as OffersApi from "../../network/offers_api";
import { Col, Container, Row } from "react-bootstrap";
import Category from "../Category";

const CategoryPage = () => {
    const [categories, setCategories] = useState<CategoryModel[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        const previousBackground = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";

        async function loadCategories() {
            try {
                const fetchedCategories = await OffersApi.fetchCategories();
                if (active) setCategories(fetchedCategories);
            } catch {
                if (active) setError("Categories could not be loaded. Please try again.");
            } finally {
                if (active) setLoading(false);
            }
        }

        void loadCategories();
        return () => {
            active = false;
            document.body.style.backgroundColor = previousBackground;
        };
    }, []);

    return (
        <Container>
            {loading ? <p role="status">Loading categories...</p>
                : error ? <p role="alert">{error}</p>
                    : categories.length > 0 ? <Row xs={1} md={2} xl={3}>
                        {categories.map(category => (
                            <Col key={category._id}><Category category={category} /></Col>
                        ))}
                    </Row>
                        : <p>No categories found.</p>}
        </Container>
    );
};

export default CategoryPage;
