const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');

async function checkResult() {
    try {
        // Read user.json to get cookies
        const userData = JSON.parse(fs.readFileSync('user.json', 'utf8'));
        const cookies = userData.cookies;

        const config = {
            method: 'get',
            url: 'https://github.com/settings/education/benefits?locale=en-US',
            headers: {
                'Host': 'github.com',
                'Connection': 'keep-alive',
                'Cache-Control': 'max-age=0',
                'sec-ch-ua': '"Not(A:Brand";v="8", "Chromium";v="144", "Google Chrome";v="144"',
                'sec-ch-ua-mobile': '?0',
                'sec-ch-ua-platform': '"Windows"',
                'Upgrade-Insecure-Requests': '1',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
                'Sec-Fetch-Site': 'same-origin',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-User': '?1',
                'Sec-Fetch-Dest': 'document',
                'Referer': 'https://github.com/education',
                'Accept-Encoding': 'gzip, deflate, br, zstd',
                'Accept-Language': 'en-US,en;q=0.9',
                'Cookie': cookies
            }
        };

        const response = await axios.request(config);
        const $ = cheerio.load(response.data);

        // Loop through elements to find "Approved"
        // The user provided snippet: <span data-view-component="true" class="my-1 col-3 px-3 d-inline-block text-bold f6">Approved</span>
        let isApproved = false;

        $('span.text-bold.f6').each((i, el) => {
            if ($(el).text().trim() === 'Approved') {
                isApproved = true;
            }
            else if ($(el).text().trim() === 'Denied') {
                isApproved = false;
            }
        });

        if (isApproved) {
            console.log('Approved');
            return 'Approved';
        } else {
            console.log(false);
            return false;
        }

    } catch (error) {
        console.error(error);
        return false;
    }
}

checkResult();
