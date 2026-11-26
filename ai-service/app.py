from flask import Flask, request, jsonify
from flask_cors import CORS
import pandas as pd
from prophet import Prophet
import os
import cv2
import numpy as np
import base64
import requests
from concurrent.futures import ThreadPoolExecutor

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
KAGGLE_TRAIN_PATH = os.path.join(BASE_DIR, 'train.csv')
FALLBACK_DATA_PATH = os.path.join(BASE_DIR, 'data', 'sample_sales.csv')

# Cache processed Kaggle dataset and product histograms in memory
cached_kaggle_df = None
cached_histograms = {}


def get_kaggle_sales_data():
    """Load, aggregate, and date-shift Kaggle train.csv to current date (Nov 2026)."""
    global cached_kaggle_df
    if cached_kaggle_df is not None:
        return cached_kaggle_df.copy()

    print("Loading and processing Kaggle train.csv...")
    raw_df = pd.read_csv(KAGGLE_TRAIN_PATH)

    # Aggregate 913k store-item rows into daily total wholesale volume
    daily_df = raw_df.groupby('date', as_index=False)['sales'].sum()
    daily_df.rename(columns={'date': 'ds', 'sales': 'y'}, inplace=True)
    daily_df['ds'] = pd.to_datetime(daily_df['ds'])

    # Shift historical dates (2013-2017) so the dataset ends at today (Nov 26, 2026)
    max_date = daily_df['ds'].max()
    target_end_date = pd.to_datetime('2026-11-26')
    daily_df['ds'] = daily_df['ds'] + (target_end_date - max_date)

    # Scale unit volume to realistic B2B wholesale PKR revenue
    daily_df['y'] = daily_df['y'] * 150

    cached_kaggle_df = daily_df
    print(f"Kaggle train.csv ready: {len(cached_kaggle_df)} days up to {cached_kaggle_df['ds'].max().date()}")
    return cached_kaggle_df.copy()


@app.route('/', methods=['GET'])
def home():
    return jsonify({
        'message': 'TradeHub PK AI Predictor Service is running',
        'dataset': 'Kaggle train.csv' if os.path.exists(KAGGLE_TRAIN_PATH) else 'sample_sales.csv'
    })


@app.route('/api/predict', methods=['POST'])
def predict():
    """
    Expects JSON: { "periods": 30 }  (number of future days to forecast)
    Optionally: { "salesData": [{"ds": "2026-01-01", "y": 45000}, ...] }
    Uses real Kaggle train.csv by default for accurate B2B forecasting.
    """
    try:
        req_data = request.get_json() or {}
        periods = int(req_data.get('periods', 30))
        custom_data = req_data.get('salesData')

        if custom_data:
            df = pd.DataFrame(custom_data)
            df['ds'] = pd.to_datetime(df['ds'])
        elif os.path.exists(KAGGLE_TRAIN_PATH):
            df = get_kaggle_sales_data()
        elif os.path.exists(FALLBACK_DATA_PATH):
            df = pd.read_csv(FALLBACK_DATA_PATH)
            df['ds'] = pd.to_datetime(df['ds'])
        else:
            return jsonify({'error': 'No dataset found. Place train.csv inside ai-service folder.'}), 400

        model = Prophet(daily_seasonality=False, weekly_seasonality=True, yearly_seasonality=True)
        model.fit(df)

        future = model.make_future_dataframe(periods=periods)
        forecast = model.predict(future)

        # Return only the forecasted (future) portion
        result = forecast[['ds', 'yhat', 'yhat_lower', 'yhat_upper']].tail(periods).copy()
        result['ds'] = result['ds'].dt.strftime('%Y-%m-%d')

        # Calculate growth trend summary (exact format expected by React Native app)
        recent_avg = df['y'].tail(30).mean()
        predicted_avg = result['yhat'].mean()
        growth_pct = round(((predicted_avg - recent_avg) / recent_avg) * 100, 1)

        return jsonify({
            'forecast': result.to_dict(orient='records'),
            'summary': {
                'recentAverage': round(recent_avg, 0),
                'predictedAverage': round(predicted_avg, 0),
                'growthPercent': growth_pct,
            }
        })

    except Exception as e:
        return jsonify({'error': str(e)}), 500


def get_image_histogram(image):
    """Compute a color histogram for an image (used for similarity comparison)."""
    hist = cv2.calcHist([image], [0, 1, 2], None, [8, 8, 8], [0, 256, 0, 256, 0, 256])
    cv2.normalize(hist, hist)
    return hist.flatten()


def decode_base64_image(base64_string):
    """Decode a base64 image string into an OpenCV image."""
    if ',' in base64_string:
        base64_string = base64_string.split(',')[1]
    img_data = base64.b64decode(base64_string)
    img_array = np.frombuffer(img_data, dtype=np.uint8)
    image = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
    return image


def fetch_and_compute_hist(product):
    """Download product image in parallel and cache its OpenCV histogram."""
    image_url = product.get('imageUrl')
    prod_id = product.get('id')
    if not image_url or not prod_id:
        return None
    if prod_id in cached_histograms:
        return (prod_id, cached_histograms[prod_id])
    try:
        headers = {'User-Agent': 'Mozilla/5.0'}
        resp = requests.get(image_url, headers=headers, timeout=2)
        img_array = np.frombuffer(resp.content, dtype=np.uint8)
        product_image = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
        if product_image is None:
            return None
        hist = get_image_histogram(product_image)
        cached_histograms[prod_id] = hist
        return (prod_id, hist)
    except Exception:
        return None


@app.route('/api/visual-search', methods=['POST'])
def visual_search():
    """
    Expects JSON: { "image": "base64_string", "products": [{"id": "...", "imageUrl": "..."}] }
    Returns products sorted by visual similarity to the uploaded image.
    """
    try:
        req_data = request.get_json()
        base64_image = req_data.get('image')
        products = req_data.get('products', [])

        if not base64_image:
            return jsonify({'error': 'No image provided'}), 400

        query_image = decode_base64_image(base64_image)
        if query_image is None:
            return jsonify({'error': 'Could not decode image'}), 400

        query_hist = get_image_histogram(query_image)

        results = []
        with ThreadPoolExecutor(max_workers=15) as executor:
            futures = [executor.submit(fetch_and_compute_hist, p) for p in products]
            for future in futures:
                res = future.result()
                if res:
                    prod_id, product_hist = res
                    similarity = cv2.compareHist(query_hist, product_hist, cv2.HISTCMP_CORREL)
                    results.append({
                        'productId': prod_id,
                        'similarity': round(float(similarity), 4),
                    })

        results.sort(key=lambda x: x['similarity'], reverse=True)

        return jsonify({'matches': results[:10]})

    except Exception as e:
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    if os.path.exists(KAGGLE_TRAIN_PATH):
        get_kaggle_sales_data()
    app.run(debug=True, port=5001, host='0.0.0.0')