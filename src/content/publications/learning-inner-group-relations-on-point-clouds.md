---
slug: learning-inner-group-relations-on-point-clouds
title: Learning Inner-Group Relations on Point Clouds
order: 0
featured: true
date: "2021-07-25"
links:
  - label: PDF
    url: https://openaccess.thecvf.com/content/ICCV2021/papers/Ran_Learning_Inner-Group_Relations_on_Point_Clouds_ICCV_2021_paper.pdf
  - label: ArXiv
    url: https://arxiv.org/abs/2108.12468
media:
  - type: image
    src: /media/images/rpnet-classification-results.png
    alt: RPNet classification accuracy comparison table
  - type: image
    src: /media/images/rpnet-segmentation-results.png
    alt: RPNet semantic segmentation comparison table
venue: ICCV 2021
authors:
  - name: Haoxi Ran
    self: true
  - name: Wei Zhuo
    self: false
  - name: Jun Liu
    self: false
  - name: Li Lu
    self: false
abstract: A scalable and efficient relation-based module, called group relation aggregator, to compute a feature of a group based on the aggregation of the features of the inner-group points weighted by geometric relations and semantic relations.
---

## Authors
**Haoxi Ran**, Wei Zhuo, Jun Liu, Li Lu

## Abstraction
The prevalence of relation networks in computer vision is in stark contrast to underexplored point-based methods. 
In this paper, we explore the possibilities of local relation operators and survey their feasibility. 
We propose a scalable and efficient module, called group relation aggregator. 
The module computes a feature of a group based on the aggregation of the features of the inner-group points weighted by geometric relations and semantic relations. 
For convenience, we generalize groupwise operations to assemble this module. 
We adopt this module to design our **RPNet**. We further verify the expandability of RPNet, in terms of both depth and width, on the tasks of classification and segmentation. 
Surprisingly, empirical results show that wider RPNet fits for classification, while deeper RPNet works better on segmentation. 
RPNet achieves state-of-the-art for classification and segmentation on challenging benchmarks. 
We also compare our local aggregator with PointNet++, with around **30%** parameters and **50%** computation saving. 
Finally, we conduct experiments to reveal the robustness of RPNet with regard to rigid transformation and noises.
