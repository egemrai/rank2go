import { Category as CategoryModel } from "../models/category";
import { Link } from "react-router-dom";
import style from "../styles/HomeCategories.module.css";

const CATEGORY_IMAGES: Partial<Record<string, string>> = {
    lol: "homepage_category_lol.png",
    valorant: "homepage_category_valorant.png",
};

interface CategoryProps {
    category: CategoryModel;
    tabIndex?: number;
}

const Category = ({ category, tabIndex }: CategoryProps) => {
    const image = CATEGORY_IMAGES[category.name.trim().toLowerCase()];

    return (
        <Link
            to={`/category/${encodeURIComponent(category.name)}`}
            className={`${style.card} ${image ? style.imageCard : ""}`}
            tabIndex={tabIndex}
        >
            {image && (
                <img
                    className={style.categoryImage}
                    src={`${process.env.PUBLIC_URL}/images/homepage/categories/${image}`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                />
            )}
            <span className={style.categoryName}>{category.name}</span>
        </Link>
    );
};

export default Category;
