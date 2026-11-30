
let allData = [];
let revenueChart;
let cacChart;

const money = value =>
    value.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2
    });

const number = value =>
    value.toLocaleString("en-US");

function averageCAC(data) {
    const valid = data.filter(row =>
        Number.isFinite(row.Customer_Acquisition_Cost)
    );

    return valid.length
        ? valid.reduce((sum, row) =>
            sum + row.Customer_Acquisition_Cost, 0
        ) / valid.length
        : null;
}

function formatCAC(value) {
    return value === null ? "N/A" : money(value);
}

// Load original WOC dataset
Papa.parse("data/woc_track_g_marketing.csv", {
    download: true,
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,

    complete: function(results) {
        allData = results.data.filter(row =>
            row.Channel &&
            Number.isFinite(row.Spend) &&
            Number.isFinite(row.Conversions) &&
            Number.isFinite(row.Revenue_Generated)
        );

        if (!allData.length) {
            showError();
            return;
        }

        updateDashboard("all");
    },

    error: showError
});

function showError() {
    document.getElementById("insights").textContent =
        "Unable to load campaign data. Check the dataset path.";
    document.getElementById("campaignTable").textContent =
        "Campaign data unavailable.";
}

// Marketing channel filter
document.getElementById("channelFilter")
    .addEventListener("change", function() {
        updateDashboard(this.value);
    });

// Update dashboard
function updateDashboard(channel) {

    const data = channel === "all"
        ? allData
        : allData.filter(row => row.Channel === channel);

    const spend = data.reduce(
        (sum, row) => sum + row.Spend, 0);

    const revenue = data.reduce(
        (sum, row) => sum + row.Revenue_Generated, 0);

    const conversions = data.reduce(
        (sum, row) => sum + row.Conversions, 0);

    const cac = averageCAC(data);

    document.getElementById("totalSpend").textContent =
        money(spend);

    document.getElementById("totalRevenue").textContent =
        money(revenue);

    document.getElementById("totalConversions").textContent =
        number(conversions);

    document.getElementById("averageCAC").textContent =
        formatCAC(cac);

    document.querySelector("#averageCAC + span").textContent =
        "Average reported campaign CAC";

    updateCharts(data);
    updateTable(data);
    generateInsights(data, spend, revenue, conversions);
}

// Group data by marketing channel
function groupChannels(data) {

    const groups = {};

    data.forEach(row => {
        if (!groups[row.Channel]) {
            groups[row.Channel] = {
                spend: 0,
                revenue: 0,
                conversions: 0,
                rows: []
            };
        }

        const group = groups[row.Channel];

        group.spend += row.Spend;
        group.revenue += row.Revenue_Generated;
        group.conversions += row.Conversions;
        group.rows.push(row);
    });

    return groups;
}

// Interactive charts
function updateCharts(data) {

    const groups = groupChannels(data);
    const channels = Object.keys(groups);

    if (revenueChart) revenueChart.destroy();
    if (cacChart) cacChart.destroy();

    Chart.defaults.color = "#b0b0b0";
    Chart.defaults.borderColor = "#333333";

    revenueChart = new Chart(
        document.getElementById("revenueChart"), {
            type: "bar",

            data: {
                labels: channels,
                datasets: [{
                    label: "Revenue",
                    data: channels.map(
                        c => groups[c].revenue),
                    backgroundColor: "#ff7a18",
                    borderRadius: 6
                }]
            },

            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: value =>
                                "$" + number(value)
                        }
                    }
                }
            }
        }
    );

    cacChart = new Chart(
        document.getElementById("cacChart"), {
            type: "bar",

            data: {
                labels: channels,
                datasets: [{
                    label: "Average CAC",
                    data: channels.map(c =>
                        averageCAC(groups[c].rows)),
                    backgroundColor: "#f5a623",
                    borderRadius: 6
                }]
            },

            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: value =>
                                "$" + number(value)
                        }
                    }
                }
            }
        }
    );
}

// Campaign performance table
function updateTable(data) {

    const table = document.getElementById("campaignTable");
    table.innerHTML = "";

    const sorted = [...data].sort(
        (a, b) => b.Revenue_Generated - a.Revenue_Generated
    );

    sorted.slice(0, 15).forEach(row => {

        const tr = document.createElement("tr");

        const values = [
            row.Campaign_Name,
            row.Channel,
            money(row.Spend),
            number(row.Conversions),
            money(row.Revenue_Generated),
            formatCAC(
                Number.isFinite(row.Customer_Acquisition_Cost)
                    ? row.Customer_Acquisition_Cost
                    : null
            )
        ];

        values.forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            tr.appendChild(td);
        });

        table.appendChild(tr);
    });

    if (!sorted.length) {
        const tr = table.insertRow();
        const td = tr.insertCell();
        td.colSpan = 6;
        td.textContent = "No matching campaigns.";
    }
}

// Automated marketing decision support
function generateInsights(data, spend, revenue, conversions) {

    const insights = document.getElementById("insights");
    insights.innerHTML = "";

    const groups = groupChannels(data);

    const rankings = Object.entries(groups)
        .map(([channel, values]) => ({
            channel,
            cac: averageCAC(values.rows),
            revenue: values.revenue,
            roas: values.spend > 0
                ? values.revenue / values.spend
                : null
        }));

    const validCAC = rankings
        .filter(item => item.cac !== null)
        .sort((a, b) => a.cac - b.cac);

    const validROAS = rankings
        .filter(item => item.roas !== null)
        .sort((a, b) => b.roas - a.roas);

    const roas = spend > 0
        ? (revenue / spend).toFixed(2) + "x"
        : "N/A";

    function addInsight(title, message) {
        const p = document.createElement("p");
        const strong = document.createElement("strong");

        strong.textContent = title + ": ";
        p.appendChild(strong);
        p.appendChild(document.createTextNode(message));

        insights.appendChild(p);
    }

    addInsight(
        "Marketing Overview",
        `${number(data.length)} advertising records generated
        ${money(revenue)} in revenue and
        ${number(conversions)} conversions.`
    );

    addInsight(
        "Return on Ad Spend",
        `The selected marketing channels generated
        ${roas} in revenue relative to advertising spend.`
    );

    if (validCAC.length > 1) {

        const best = validCAC[0];
        const worst = validCAC[validCAC.length - 1];

        addInsight(
            "Most Efficient Channel",
            `${best.channel} has the lowest average reported
            CAC at ${money(best.cac)}.`
        );

        addInsight(
            "Improvement Opportunity",
            `${worst.channel} has the highest average reported
            CAC at ${money(worst.cac)}. WOC should evaluate
            its campaign targeting and spending efficiency.`
        );
    }

    if (validROAS.length > 1) {

        const best = validROAS[0];

        addInsight(
            "Budget Recommendation",
            `Consider testing additional investment in
            ${best.channel}, which has the highest observed
            return on ad spend at ${best.roas.toFixed(2)}x.
            Validate results before reallocating budgets.`
        );
    }

    addInsight(
        "Data Limitations",
        "Reported CAC is averaged across advertising records. " +
        "Revenue does not represent profit, and historical " +
        "performance does not guarantee future results."
    );

    addInsight(
        "Responsible Use",
        "These rule-based insights support managerial decisions. " +
        "All recommendations should be reviewed by WOC's " +
        "marketing team before implementation."
    );
}

