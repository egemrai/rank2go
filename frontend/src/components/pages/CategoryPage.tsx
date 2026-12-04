import { useEffect, useState } from "react";
import { Category as CategoryModel } from "../../models/category";
import * as OffersApi from "../../network/offers_api";
import { Container } from "react-bootstrap";
import Category from "../Category";
import style from "../../styles/Catalog.module.css";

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
        <Container className={style.page}>
            <h1 className={style.title}>Categories</h1>
            {loading ? <p role="status">Loading categories...</p>
                : error ? <p role="alert">{error}</p>
                    : categories.length > 0 ? <div className={style.categoryGrid}>
                        {categories.map(category => (
                            <Category key={category._id} category={category} />
                        ))}
                    </div>
                        : <p>No categories found.</p>}
        </Container>
    );
};

export default CategoryPage;
